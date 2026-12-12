package server

import (
	"bytes"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"connectrpc.com/connect"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/querylane/querylane/backend/authz"
	serverconfig "github.com/querylane/querylane/backend/config/server"
	"github.com/querylane/querylane/backend/interceptor"
	api "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1"
	rpc "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1/consolev1alpha1connect"
)

func TestDemoPolicy(t *testing.T) {
	t.Parallel()
	cfg := defaultConfig()
	cfg.DemoMode = true
	require.Error(t, cfg.Validate())
	cfg.Instances = []*serverconfig.InstanceConfig{{ID: "demo", Database: "shop"}}
	p, err := newRPCPolicy(cfg, false, true)
	require.NoError(t, err)
	for _, method := range []string{"unknown", rpc.InstanceServiceCreateInstanceProcedure, rpc.InstanceServiceTestInstanceConnectionProcedure, rpc.SQLServiceExecuteQueryProcedure, rpc.SQLServiceExplainQueryProcedure, rpc.OnboardingServiceSetupAppDatabaseProcedure, rpc.ViewServiceRefreshMaterializedViewProcedure, rpc.TableDataServiceStreamRowsProcedure, rpc.DatabaseServiceGetDatabaseQueryInsightsProcedure, rpc.AdminServiceListReplicasProcedure} {
		assert.False(t, p.Allows(method), method)
	}
	assert.True(t, p.Allows(rpc.OnboardingServiceGetOnboardingStateProcedure))
	assert.True(t, p.Allows(rpc.TableDataServiceReadRowsProcedure))
	for _, name := range []string{"instances/demo/databases/shop/schemas/pg_catalog/tables/example", "instances/demo/databases/shop/schemas/information_schema/tables/columns", "instances/demo/databases/shop/schemas/pg_toast/tables/pg_toast_1", "instances/demo/databases/other/schemas/public/tables/orders", "instances/other/databases/shop/schemas/public/tables/orders"} {
		assert.False(t, p.allowRows(&api.ReadRowsRequest{Name: name}))
	}
	// Application schemas are not hardcoded: any user schema of the configured database is readable.
	assert.True(t, p.allowRows(&api.ReadRowsRequest{Name: "instances/demo/databases/shop/schemas/catalog/tables/products"}))
	assert.True(t, p.allowRows(&api.ReadRowsRequest{Name: "instances/demo/databases/shop/schemas/sales/tables/invoices"}))
	rows := &api.ReadRowsRequest{Name: "instances/demo/databases/shop/schemas/public/tables/orders", PageSize: 500, CellValueMode: api.CellValueMode_CELL_VALUE_MODE_FULL}
	require.True(t, p.allowRows(rows))
	assert.EqualValues(t, 100, rows.PageSize)
	assert.EqualValues(t, 1<<20, rows.MaxResponseBytes)
	assert.Equal(t, api.CellValueMode_CELL_VALUE_MODE_PREVIEW, rows.CellValueMode)
	cfg.DemoMode = false
	p, err = newRPCPolicy(cfg, false, true)
	require.NoError(t, err)
	assert.True(t, p.Allows(rpc.SQLServiceExecuteQueryProcedure))
	cfg.ReadOnly = true
	p, err = newRPCPolicy(cfg, false, true)
	require.NoError(t, err)
	assert.False(t, p.Allows(rpc.ViewServiceRefreshMaterializedViewProcedure))
}

func TestDemoActivityPrivacy(t *testing.T) {
	t.Parallel()
	activity := func() *api.ConnectionActivityHealth {
		return &api.ConnectionActivityHealth{
			ActiveConnections: 1,
			ByApplication: []*api.ApplicationConnections{
				{ApplicationName: "querylane", ActiveConnections: 1, TotalConnections: 1},
			},
			Sessions: []*api.ConnectionActivitySession{{Query: "private"}},
		}
	}
	a := &api.CheckInstanceActivityResponse{Activity: activity()}
	h := &api.CheckInstanceHealthResponse{Health: &api.InstanceHealth{ConnectionActivity: activity()}}
	p, err := newRPCPolicy(&serverconfig.Config{DemoMode: true}, false, true)
	require.NoError(t, err)
	p.filterResponse(a)
	p.filterResponse(h)
	for _, summary := range []*api.ConnectionActivityHealth{a.Activity, h.Health.ConnectionActivity} {
		assert.Empty(t, summary.Sessions)
		assert.EqualValues(t, 1, summary.ActiveConnections)
		require.Len(t, summary.ByApplication, 1)
		assert.Equal(t, "querylane", summary.ByApplication[0].ApplicationName)
		assert.EqualValues(t, 1, summary.ByApplication[0].ActiveConnections)
		assert.EqualValues(t, 1, summary.ByApplication[0].TotalConnections)
	}
}

func TestDemoAdmissionReleasesSlots(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	entered := make(chan struct{}, 2)
	release := make(chan struct{})
	mux.HandleFunc(rpc.TableDataServiceReadRowsProcedure, func(w http.ResponseWriter, r *http.Request) {
		entered <- struct{}{}
		select {
		case <-release:
		case <-r.Context().Done():
		}
		w.WriteHeader(http.StatusNoContent)
	})
	handler := demoAdmission(mux, time.Minute)
	request := func() int {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequestWithContext(t.Context(), http.MethodPost, rpc.TableDataServiceReadRowsProcedure, nil))
		return rec.Code
	}
	done := make(chan int, 2)
	for range 2 {
		go func() { done <- request() }()
		<-entered
	}
	assert.Equal(t, http.StatusTooManyRequests, request())
	close(release)
	for range 2 {
		assert.Equal(t, http.StatusNoContent, <-done)
	}
	assert.Equal(t, http.StatusNoContent, request())
}

func TestPolicySnapshots(t *testing.T) {
	t.Parallel()
	cfg := defaultConfig()
	base, err := newRPCPolicy(cfg, false, false)
	require.NoError(t, err)
	current := cfg
	base.current = policySource(base, func() *serverconfig.Config { return current }, false, false)
	inFlight := base.snapshot()
	current = &serverconfig.Config{Authorization: &authz.Config{AnonymousRole: "viewer"}}
	assert.False(t, base.snapshot().Can("sql.query"))
	assert.True(t, inFlight.Can("sql.query"))
	current = &serverconfig.Config{Authorization: &authz.Config{AnonymousRole: "unknown"}}
	assert.False(t, base.snapshot().Can("sql.query"))
	current = cfg
	assert.False(t, base.snapshot().Can("sql.query"))
	current = &serverconfig.Config{Authorization: &authz.Config{AnonymousRole: "analyst"}}
	assert.True(t, base.snapshot().Can("sql.query"))
}

func TestPermissionBoundaries(t *testing.T) {
	t.Parallel()
	cfg := defaultConfig()
	cfg.Authorization = &authz.Config{AnonymousRole: "support", Roles: map[string]authz.Role{"support": {Permissions: []string{"data.read", "data.export", "sql.explain", "instances.read", "insights.read"}}}}
	policy, err := newRPCPolicy(cfg, false, false)
	require.NoError(t, err)
	req := &api.ExplainQueryRequest{Parent: "instances/one/databases/two"}
	assert.True(t, policy.allowRequest(req))
	req.Analyze = true
	assert.False(t, policy.allowRequest(req))
	assert.False(t, policy.allowRequest(&api.ReadRowsRequest{CellValueMode: api.CellValueMode_CELL_VALUE_MODE_FULL}))
	assert.False(t, policy.allowRequest(&api.StreamRowsRequest{CellValueMode: api.CellValueMode_CELL_VALUE_MODE_FULL}))
	assert.True(t, policy.allowRequest(&api.StreamRowsRequest{}))
	insights := &api.GetDatabaseQueryInsightsResponse{QueryInsights: &api.DatabaseQueryInsights{TopQueries: []*api.QueryRuntimeInsight{{Query: "private"}}}}
	policy.filterResponse(insights)
	assert.Empty(t, insights.QueryInsights.TopQueries[0].Query)
	response := &api.GetConsoleConfigResponse{ConfigFilePath: "private", DatabaseStatus: &api.AppDatabaseStatus{Error: "private"}}
	policy.filterResponse(response)
	assert.Empty(t, response.ConfigFilePath)
	assert.NotContains(t, response.DatabaseStatus.Error, "private")
	assert.Len(t, response.EffectivePermissions, 5)
	schemas := &api.ListSchemasResponse{SyncMetadata: &api.CatalogSyncMetadata{SyncError: "internal error"}}
	tables := &api.ListTablesResponse{SyncMetadata: &api.CatalogSyncMetadata{SyncError: "internal error"}}
	policy.filterResponse(schemas)
	policy.filterResponse(tables)
	assert.Empty(t, schemas.SyncMetadata.SyncError)
	assert.Empty(t, tables.SyncMetadata.SyncError)
}

func TestDemoTargetScoping(t *testing.T) {
	t.Parallel()
	cfg := defaultConfig()
	cfg.DemoMode = true
	cfg.Instances = []*serverconfig.InstanceConfig{{ID: "demo", Database: "shop"}}
	p, err := newRPCPolicy(cfg, false, true)
	require.NoError(t, err)

	allowed := []any{
		&api.GetConsoleConfigRequest{},
		&api.ListInstancesRequest{},
		&api.GetDatabaseRequest{Name: "instances/demo/databases/shop"},
		&api.ListSchemasRequest{Parent: "instances/demo/databases/shop"},
		&api.GetSchemaRequest{Name: "instances/demo/databases/shop/schemas/public"},
		&api.ListTablesRequest{Parent: "instances/demo/databases/shop/schemas/public"},
		&api.GetTableRequest{Name: "instances/demo/databases/shop/schemas/public/tables/orders"},
		&api.ListTableColumnsRequest{Parent: "instances/demo/databases/shop/schemas/public/tables/orders"},
		&api.ListViewsRequest{Parent: "instances/demo/databases/shop/schemas/public"},
		&api.GetViewRequest{Name: "instances/demo/databases/shop/schemas/public/views/order_summary"},
		&api.ListViewDependenciesRequest{Parent: "instances/demo/databases/shop/schemas/public/views/order_summary"},
		&api.GetViewDependencyRequest{Name: "instances/demo/databases/shop/schemas/public/views/order_summary/viewDependencies/dep1"},
	}
	for _, req := range allowed {
		assert.True(t, p.allowRequest(req), "%T should be allowed", req)
	}

	denied := []any{
		&api.GetDatabaseRequest{Name: "instances/demo/databases/postgres"},
		&api.ListSchemasRequest{Parent: "instances/demo/databases/postgres"},
		&api.GetSchemaRequest{Name: "instances/demo/databases/postgres/schemas/public"},
		&api.ListTablesRequest{Parent: "instances/demo/databases/postgres/schemas/public"},
		&api.GetTableRequest{Name: "instances/demo/databases/postgres/schemas/public/tables/orders"},
		&api.ListTableColumnsRequest{Parent: "instances/demo/databases/postgres/schemas/public/tables/orders"},
		&api.ListViewsRequest{Parent: "instances/demo/databases/postgres/schemas/public"},
		&api.GetViewRequest{Name: "instances/demo/databases/postgres/schemas/public/views/order_summary"},
		&api.ListViewDependenciesRequest{Parent: "instances/demo/databases/postgres/schemas/public/views/order_summary"},
		&api.ListViewDependenciesRequest{Parent: "instances/demo/databases/shop/schemas/pg_catalog/views/pg_views"},
		&api.GetViewDependencyRequest{Name: "instances/demo/databases/shop/schemas/pg_catalog/views/pg_views/viewDependencies/dep1"},
		&api.GetViewDependencyRequest{Name: "instances/demo/databases/postgres/schemas/public/views/order_summary/viewDependencies/dep1"},
		&api.ListReplicasRequest{},
	}
	for _, req := range denied {
		assert.False(t, p.allowRequest(req), "%T should be denied", req)
	}
}

func TestProtectedOptionsLogsDeniedRequests(t *testing.T) {
	t.Parallel()
	cfg := defaultConfig()
	cfg.Authorization = &authz.Config{AnonymousRole: "viewer"}
	p, err := newRPCPolicy(cfg, false, false)
	require.NoError(t, err)

	var buf bytes.Buffer
	al := interceptor.NewAccessLoggerInterceptor(slog.New(slog.NewJSONHandler(&buf, nil)))

	path, handler := rpc.NewAdminServiceHandler(&rpc.UnimplementedAdminServiceHandler{}, protectedOptions(p, al)...)
	mux := http.NewServeMux()
	mux.Handle(path, handler)

	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, rpc.AdminServiceListReplicasProcedure, bytes.NewBufferString("{}"))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusForbidden, rec.Code)
	assert.Contains(t, buf.String(), `"request_method":"ListReplicas"`)
	assert.Contains(t, buf.String(), `"status_code":"permission_denied"`)
}

func TestDemoPublicErrorKeepsVisitorSQLErrors(t *testing.T) {
	t.Parallel()
	cfg := defaultConfig()
	cfg.DemoMode = true
	p := rpcPolicy{cfg: cfg}
	syntax := connect.NewError(connect.CodeInvalidArgument, errors.New(`syntax error at or near "selec"`))
	timeout := connect.NewError(connect.CodeDeadlineExceeded, errors.New("query exceeded the 5s demo limit"))
	internal := connect.NewError(connect.CodeUnavailable, errors.New("dial tcp demo-postgres:5432: connection refused"))

	for _, tc := range []struct {
		name, procedure string
		err             error
		wantMessage     string
	}{
		{"workbench syntax error", rpc.SQLServiceExecuteQueryProcedure, syntax, `syntax error at or near "selec"`},
		{"validation error", rpc.SQLServiceValidateQueryProcedure, syntax, `syntax error at or near "selec"`},
		{"workbench timeout", rpc.SQLServiceExecuteQueryProcedure, timeout, "query exceeded the 5s demo limit"},
		{"connection failure stays hidden", rpc.SQLServiceExecuteQueryProcedure, internal, "demo request could not be completed"},
		{"non-SQL error stays hidden", rpc.TableServiceListTablesProcedure, syntax, "demo request could not be completed"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got := p.publicError(tc.procedure, tc.err)
			assert.Equal(t, connect.CodeOf(tc.err), connect.CodeOf(got))
			var ce *connect.Error
			require.ErrorAs(t, got, &ce)
			assert.Equal(t, tc.wantMessage, ce.Message())
		})
	}
}
