package server

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"connectrpc.com/connect"

	"github.com/querylane/querylane/backend/authz"
	serverconfig "github.com/querylane/querylane/backend/config/server"
	api "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1"
	rpc "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1/consolev1alpha1connect"
	"github.com/querylane/querylane/backend/resource"
)

// Apply the policy to Connect's resolved procedure, regardless of wire format.
type rpcPolicy struct {
	*authz.Policy

	cfg     *serverconfig.Config
	current func() *authz.Policy
}

func newRPCPolicy(cfg *serverconfig.Config, bootstrap, managed bool) (rpcPolicy, error) {
	dbs := make(map[string]string)
	for _, inst := range cfg.Instances {
		dbs[inst.ID] = inst.EffectiveDatabase()
	}
	policy, err := authz.Compile(cfg.Authorization, authz.Restrictions{
		Bootstrap: bootstrap, Managed: managed || len(dbs) > 0, DisableSetup: cfg.DisableSetup,
		ReadOnly: cfg.ReadOnly, Demo: cfg.DemoMode, DemoSQL: cfg.DemoAllowSQL, Databases: dbs,
	})
	return rpcPolicy{cfg: cfg, Policy: policy}, err
}

func policyDenied() error {
	return connect.NewError(connect.CodePermissionDenied, errors.New("this operation is disabled by the server policy"))
}

func (p rpcPolicy) WrapUnary(next connect.UnaryFunc) connect.UnaryFunc {
	return func(ctx context.Context, req connect.AnyRequest) (connect.AnyResponse, error) {
		decision := p.snapshot()
		if !decision.Allows(req.Spec().Procedure) || !decision.allowRequest(req.Any()) {
			return nil, policyDenied()
		}
		res, err := next(decision.Context(ctx), req)
		if err != nil {
			return nil, decision.publicError(req.Spec().Procedure, err)
		}
		decision.filterResponse(res.Any())
		return res, nil
	}
}

func (p rpcPolicy) WrapStreamingClient(next connect.StreamingClientFunc) connect.StreamingClientFunc {
	return next
}

func (p rpcPolicy) WrapStreamingHandler(next connect.StreamingHandlerFunc) connect.StreamingHandlerFunc {
	return func(ctx context.Context, conn connect.StreamingHandlerConn) error {
		decision := p.snapshot()
		if !decision.Allows(conn.Spec().Procedure) {
			return policyDenied()
		}
		return decision.publicError(conn.Spec().Procedure, next(decision.Context(ctx), &authorizedStream{StreamingHandlerConn: conn, policy: decision}))
	}
}

func (p rpcPolicy) snapshot() rpcPolicy {
	if p.current != nil {
		p.Policy = p.current()
	}
	return p
}

// publicError hides internal failure details (hostnames, paths, driver
// errors) from anonymous demo visitors. Errors caused by the visitor's own SQL
// pass through unchanged: they only describe the statement the visitor typed
// or objects SQL can already reveal, and without them the workbench answers a
// typo or an unknown table with an unexplained "request could not be completed".
func (p rpcPolicy) publicError(procedure string, err error) error {
	if err == nil || !p.cfg.DemoMode || visitorSQLError(procedure, err) {
		return err
	}
	return connect.NewError(connect.CodeOf(err), errors.New("demo request could not be completed"))
}

// Connect decodes the first streaming request after entering the interceptor.
// Check it before handing the decoded message to the service.
type authorizedStream struct {
	connect.StreamingHandlerConn

	policy rpcPolicy
}

func (s *authorizedStream) Receive(msg any) error {
	if err := s.StreamingHandlerConn.Receive(msg); err != nil {
		return err
	}
	if !s.policy.allowRequest(msg) {
		return policyDenied()
	}
	return nil
}

func (s *authorizedStream) Send(msg any) error {
	if rows, ok := msg.(*api.StreamRowsResponse); ok && !s.policy.Can("data.read_cell") {
		clearCellTokens(rows.GetBatch().GetRows())
	}
	if !s.policy.Can("diagnostics.read") {
		if q, ok := msg.(*api.ExecuteQueryResponse); ok && q.GetStats() != nil {
			q.GetStats().Notices = nil
		}
	}
	return s.StreamingHandlerConn.Send(msg)
}

func (p rpcPolicy) database(key, name string) bool {
	db, err := resource.ParseDatabaseName(name)
	if err != nil {
		return !p.cfg.DemoMode
	} // normal handlers report invalid arguments
	return p.AllowsDatabase(key, db)
}

func (p rpcPolicy) allowRequest(body any) bool {
	switch req := body.(type) {
	case *api.ExecuteQueryRequest:
		if p.cfg.DemoMode {
			if req.RowLimit == 0 || req.RowLimit > demoQueryRows {
				req.RowLimit = demoQueryRows
			}
			if req.BatchSize == 0 || req.BatchSize > 100 {
				req.BatchSize = 100
			}
		}
		return p.database("sql.query", req.Parent)
	case *api.ExplainQueryRequest:
		return p.database("sql.explain", req.Parent) && (!req.Analyze || p.database("sql.query", req.Parent))
	case *api.ValidateQueryRequest:
		return p.database("sql.validate", req.Parent)
	case *api.ReadRowsRequest:
		if p.cfg.DemoMode {
			return p.allowRows(req)
		}
		return p.cellMode(req.CellValueMode)
	case *api.StreamRowsRequest:
		return p.Can("data.read") && p.cellMode(req.CellValueMode)
	case *api.ReadCellValueRequest:
		if !p.Can("data.read") {
			return false
		}
		if p.cfg.DemoMode {
			if req.MaxBytes == 0 || req.MaxBytes > 256<<10 {
				req.MaxBytes = 256 << 10
			}
			return p.allowedRelation(req.Name)
		}
	}
	return !p.cfg.DemoMode || p.demoTarget(body)
}

func (p rpcPolicy) cellMode(mode api.CellValueMode) bool {
	return mode != api.CellValueMode_CELL_VALUE_MODE_FULL || p.Can("data.read_cell")
}

func (p rpcPolicy) demoTarget(body any) bool {
	switch req := body.(type) {
	case *api.GetConsoleConfigRequest, *api.GetOnboardingStateRequest,
		*api.ListInstancesRequest, *api.GetInstanceRequest,
		*api.GetInstanceOverviewRequest, *api.CheckInstanceHealthRequest, *api.CheckInstanceActivityRequest,
		*api.ListDatabasesRequest, *api.ListRolesRequest, *api.GetRoleRequest:
		return true
	case *api.QueryMetricsRequest:
		if db, err := resource.ParseDatabaseName(req.Target); err == nil {
			return p.AllowsDatabase("metrics.read", db)
		}
		_, err := resource.ParseInstanceName(req.Target)
		return err == nil
	case *api.GetDatabaseRequest:
		return p.database("catalog.read", req.Name)
	case *api.ListSchemasRequest:
		return p.database("catalog.read", req.Parent)
	case *api.GetSchemaRequest:
		return p.catalogSchema(req.Name)
	case *api.ListTablesRequest:
		return p.catalogSchema(req.Parent)
	case *api.GetTableRequest:
		return p.catalogRelation(req.Name)
	case *api.GetTablePartitionMetadataRequest:
		return p.allowedRelation(req.Name)
	case *api.ListTableColumnsRequest:
		return p.catalogRelation(req.Parent)
	case *api.ListTableConstraintsRequest:
		return p.catalogRelation(req.Parent)
	case *api.ListTableIndexesRequest:
		return p.catalogRelation(req.Parent)
	case *api.ListTablePoliciesRequest:
		return p.catalogRelation(req.Parent)
	case *api.ListTableTriggersRequest:
		return p.catalogRelation(req.Parent)
	case *api.ListViewsRequest:
		return p.catalogSchema(req.Parent)
	case *api.GetViewRequest:
		return p.catalogRelation(req.Name)
	case *api.GetViewDependencyRequest:
		dep, err := resource.ParseViewDependencyName(req.Name)
		return err == nil && !systemSchema(dep.SchemaID) && p.AllowsDatabase("catalog.read", resource.NewDatabaseName(dep.InstanceID, dep.DatabaseID))
	case *api.ListViewDependenciesRequest:
		return p.allowedRelation(req.Parent)
	case *api.ListExtensionsRequest:
		return p.database("extensions.read", req.Parent)
	case *api.ListRoleGrantsRequest:
		return p.database("roles.read", req.Database)
	case *api.ListRoleOwnedObjectsRequest:
		return p.database("roles.read", req.Database)
	case *api.ListRoleDefaultPrivilegesRequest:
		return p.database("roles.read", req.Database)
	case *api.ListPublicGrantsRequest:
		return p.database("roles.read", req.Parent)
	default:
		return false
	}
}

func (p rpcPolicy) catalogSchema(name string) bool {
	schema, err := resource.ParseSchemaName(name)
	return err == nil && p.AllowsDatabase("catalog.read", schema.Parent())
}

func (p rpcPolicy) catalogRelation(name string) bool {
	rel, err := resource.ParseRelationName(name)
	return err == nil && p.AllowsDatabase("catalog.read", rel.Database())
}

func (p rpcPolicy) allowedRelation(name string) bool {
	rel, err := resource.ParseRelationName(name)
	if err != nil || systemSchema(rel.SchemaID) {
		return false
	}
	for _, inst := range p.cfg.Instances {
		if inst.ID == rel.InstanceID && inst.EffectiveDatabase() == rel.DatabaseID {
			return true
		}
	}
	return false
}

func (p rpcPolicy) allowRows(req *api.ReadRowsRequest) bool {
	if !p.allowedRelation(req.Name) {
		return false
	}
	req.PageSize = min(req.PageSize, 100)
	if req.MaxCellBytes == 0 || req.MaxCellBytes > 16384 {
		req.MaxCellBytes = 16384
	}
	if req.MaxResponseBytes == 0 || req.MaxResponseBytes > 1<<20 {
		req.MaxResponseBytes = 1 << 20
	}
	req.CellValueMode = api.CellValueMode_CELL_VALUE_MODE_PREVIEW
	if req.RowCountMode == api.RowCountMode_ROW_COUNT_MODE_EXACT {
		req.RowCountMode = api.RowCountMode_ROW_COUNT_MODE_ESTIMATE
	}
	return true
}

// Bound in-flight demo work before request decoding. Only active addresses
// occupy the map, so its size is bounded by the global ceiling.
func demoAdmission(mux *http.ServeMux, timeout time.Duration) http.Handler {
	next := http.MaxBytesHandler(mux, 256<<10)
	var mu sync.Mutex
	active := make(map[string]int)
	rowReads := make(map[string]int)
	total := 0
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, pattern := mux.Handler(r); pattern == "/" {
			mux.ServeHTTP(w, r)
			return
		}
		host, _, _ := net.SplitHostPort(r.RemoteAddr)
		rows := false
		switch r.URL.Path {
		case rpc.TableDataServiceReadRowsProcedure, rpc.TableDataServiceReadCellValueProcedure, rpc.SQLServiceExecuteQueryProcedure, rpc.SQLServiceExplainQueryProcedure, rpc.SQLServiceValidateQueryProcedure:
			rows = true
		}
		mu.Lock()
		if total >= 32 || active[host] >= 8 || (rows && rowReads[host] >= 2) {
			mu.Unlock()
			w.Header().Set("Retry-After", "1")
			http.Error(w, "demo busy", http.StatusTooManyRequests)
			return
		}
		total++
		active[host]++
		if rows {
			rowReads[host]++
		}
		mu.Unlock()
		defer func() {
			mu.Lock()
			total--
			active[host]--
			if rows {
				rowReads[host]--
			}
			if active[host] == 0 {
				delete(active, host)
				delete(rowReads, host)
			}
			mu.Unlock()
		}()
		ctx, cancel := context.WithTimeout(r.Context(), min(timeout, demoTimeout))
		defer cancel()
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func systemSchema(schema string) bool {
	return schema == "pg_catalog" || schema == "information_schema" ||
		strings.HasPrefix(schema, "pg_toast") || strings.HasPrefix(schema, "pg_temp")
}

// policySource follows the manager's validated, immutable snapshots. Keep the
// database targets and transport protections bound to the mounted services.
// Each request (including a long-running stream) uses one complete decision.
func policySource(initial rpcPolicy, current func() *serverconfig.Config, bootstrap, managed bool) func() *authz.Policy {
	var mu sync.Mutex
	last, active := initial.cfg, initial.Policy
	var rejected *serverconfig.Config
	return func() *authz.Policy {
		mu.Lock()
		defer mu.Unlock()
		next := current()
		if next == last || next == rejected {
			return active
		}
		// Removing explicit grants cannot silently restore the implicit local admin.
		// Switching the deployment profile also requires rebuilding the HTTP server.
		if next.DemoMode != initial.cfg.DemoMode {
			rejected = next
			slog.Warn("ignoring live reload that changes demo_mode; restart required")
			return active
		}
		if last.Authorization != nil && next.Authorization == nil {
			rejected = next
			slog.Warn("ignoring live reload that removes explicit authorization; set anonymous_role explicitly or restart")
			return active
		}
		cfg := *initial.cfg
		cfg.Authorization = next.Authorization
		cfg.ReadOnly = next.ReadOnly
		cfg.DisableSetup = next.DisableSetup
		cfg.DemoAllowSQL = next.DemoAllowSQL
		updated, err := newRPCPolicy(&cfg, bootstrap, managed)
		if err != nil {
			rejected = next
			slog.Warn("ignoring invalid authorization configuration on reload", slog.Any("error", err))
			return active
		}
		last, active, rejected = next, updated.Policy, nil
		return active
	}
}

func visitorSQLError(procedure string, err error) bool {
	switch procedure {
	case rpc.SQLServiceExecuteQueryProcedure, rpc.SQLServiceValidateQueryProcedure, rpc.SQLServiceExplainQueryProcedure:
	default:
		return false
	}
	return slices.Contains(visitorSQLErrorCodes, connect.CodeOf(err))
}

// Codes the SQL services use for problems with the visitor's statement:
// syntax/semantics, privileges, timeouts and result limits. Everything else
// (Unavailable, Internal, Unknown, ...) can carry infrastructure details.
var visitorSQLErrorCodes = []connect.Code{
	connect.CodeInvalidArgument, connect.CodePermissionDenied, connect.CodeResourceExhausted,
	connect.CodeDeadlineExceeded, connect.CodeCanceled, connect.CodeFailedPrecondition, connect.CodeOutOfRange,
}
