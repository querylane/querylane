// Package sqlsvc provides the SQLService implementation for ad-hoc read-only
// query execution against user-managed PostgreSQL databases.
package sqlsvc

import (
	"context"
	"errors"
	"time"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/known/durationpb"

	"github.com/querylane/querylane/backend/authz"
	"github.com/querylane/querylane/backend/connectrpc/apierrors"
	"github.com/querylane/querylane/backend/engine"
	v1alpha1 "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1"
	v1connect "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1/consolev1alpha1connect"
	"github.com/querylane/querylane/backend/resource"
)

// opExecuteQuery labels the SQL execution operation in error metadata.
const opExecuteQuery = "execute_query"

// opValidateQuery labels the statement check operation in error metadata.
const opValidateQuery = "validate_query"

// validateTimeout bounds a parse-and-describe round trip. It does no
// planning or execution, so anything slower means the pool or server is
// in trouble and the editor should just skip that check.
const validateTimeout = 5 * time.Second

// opExplainQuery labels the SQL explain operation in error metadata.
const opExplainQuery = "explain_query"

var _ v1connect.SQLServiceHandler = (*Service)(nil)

const (
	defaultRowLimit  = 1000
	defaultBatchSize = 250
	maxTimeout       = 60 * time.Second
	minTimeoutGrace  = 50 * time.Millisecond
	maxTimeoutGrace  = 500 * time.Millisecond
)

type instanceOpener interface {
	OpenInstance(ctx context.Context, name resource.InstanceName) (engine.InstanceSession, error)
}

// Service implements the SQLService RPC handlers.
type Service struct {
	connManager instanceOpener
	timeout     time.Duration
}

// NewService creates a new SQLService.
func NewService(connManager instanceOpener) *Service {
	return NewServiceWithTimeout(connManager, maxTimeout)
}

func NewServiceWithTimeout(connManager instanceOpener, timeout time.Duration) *Service {
	if timeout <= 0 {
		timeout = maxTimeout
	}
	return &Service{connManager: connManager, timeout: min(timeout, maxTimeout)}
}

// ExecuteQuery executes a read-only SQL query and streams results.
func (s *Service) ExecuteQuery(ctx context.Context, req *connect.Request[v1alpha1.ExecuteQueryRequest], stream *connect.ServerStream[v1alpha1.ExecuteQueryResponse]) error {
	dbRes, connErr := apierrors.ParseResourceWithError(req.Msg.GetParent(), "parent", resource.ParseDatabaseName)
	if connErr != nil {
		return connErr
	}

	if err := validateReadOnlyStatement(req.Msg.GetStatement()); err != nil {
		return apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: "execute_query",
		})
	}

	instSession, err := s.connManager.OpenInstance(ctx, dbRes.Instance())
	if err != nil {
		return apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opExecuteQuery,
		})
	}
	defer instSession.Close()

	dbSession, err := instSession.OpenDatabase(ctx, dbRes.DatabaseID)
	if err != nil {
		return apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opExecuteQuery,
		})
	}
	defer dbSession.Close()

	rowLimit := int(req.Msg.GetRowLimit())
	if rowLimit == 0 {
		rowLimit = defaultRowLimit
	}

	batchSize := int(req.Msg.GetBatchSize())
	if batchSize == 0 {
		batchSize = defaultBatchSize
	}

	timeout := s.timeout
	if reqTimeout := req.Msg.GetTimeout(); reqTimeout != nil && reqTimeout.AsDuration() > 0 {
		timeout = min(reqTimeout.AsDuration(), s.timeout)
	}

	queryCtx, cancel := context.WithTimeout(ctx, timeoutWithPostgresGrace(timeout))
	defer cancel()

	result, err := dbSession.ExecuteQuery(queryCtx, engine.ExecuteQueryParams{
		Statement:     req.Msg.GetStatement(),
		RowLimit:      rowLimit,
		DefaultSchema: req.Msg.GetDefaultSchema(),
		Timeout:       timeout,
	})
	if err != nil {
		return apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opExecuteQuery,
		})
	}
	defer result.Close()

	if err := stream.Send(&v1alpha1.ExecuteQueryResponse{
		Result: &v1alpha1.ExecuteQueryResponse_ColumnMetadata{
			ColumnMetadata: &v1alpha1.QueryColumnMetadata{Columns: result.Columns()},
		},
	}); err != nil {
		return err
	}

	batch := make([]*v1alpha1.TableResultRow, 0, batchSize)
	var batchBytes, totalBytes int
	batchLimit, totalLimit := 8<<20, 64<<20
	if authz.FromContext(ctx).PublicDemo() {
		batchLimit, totalLimit = 512<<10, 2<<20
	}

	flushBatch := func() error {
		if len(batch) == 0 {
			return nil
		}

		if err := stream.Send(&v1alpha1.ExecuteQueryResponse{
			Result: &v1alpha1.ExecuteQueryResponse_RowBatch{
				RowBatch: &v1alpha1.QueryRowBatch{Rows: batch},
			},
		}); err != nil {
			return err
		}

		batch = batch[:0]
		batchBytes = 0

		return nil
	}

	for result.Next() {
		row := result.Row()
		rowBytes := proto.Size(row) + 8
		if rowBytes > batchLimit || totalBytes+rowBytes > totalLimit {
			return connect.NewError(connect.CodeResourceExhausted, errors.New("SQL result exceeds the size limit. Select fewer or smaller values"))
		}
		if batchBytes+rowBytes > batchLimit {
			if err := flushBatch(); err != nil {
				return err
			}
		}
		totalBytes += rowBytes
		batchBytes += rowBytes
		batch = append(batch, row)
		if len(batch) < batchSize {
			continue
		}

		if err := flushBatch(); err != nil {
			return err
		}
	}

	if err := result.Err(); err != nil {
		return apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opExecuteQuery,
		})
	}

	if err := flushBatch(); err != nil {
		return err
	}

	stats := result.Stats()

	return stream.Send(&v1alpha1.ExecuteQueryResponse{
		Result: &v1alpha1.ExecuteQueryResponse_Stats{
			Stats: &v1alpha1.QueryStats{
				RowCount:     stats.RowCount,
				Latency:      durationpb.New(stats.Latency),
				Notices:      stats.Notices,
				Truncated:    stats.Truncated,
				CommandTag:   stats.CommandTag,
				RowsAffected: stats.RowsAffected,
			},
		},
	})
}

// ExplainQuery produces an EXPLAIN plan for a query.
func (s *Service) ExplainQuery(ctx context.Context, req *connect.Request[v1alpha1.ExplainQueryRequest]) (*connect.Response[v1alpha1.ExplainQueryResponse], error) {
	dbRes, connErr := apierrors.ParseResourceWithError(req.Msg.GetParent(), "parent", resource.ParseDatabaseName)
	if connErr != nil {
		return nil, connErr
	}

	if err := validateReadOnlyStatement(req.Msg.GetStatement()); err != nil {
		return nil, apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opExplainQuery,
		})
	}

	instSession, err := s.connManager.OpenInstance(ctx, dbRes.Instance())
	if err != nil {
		return nil, apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opExplainQuery,
		})
	}
	defer instSession.Close()

	dbSession, err := instSession.OpenDatabase(ctx, dbRes.DatabaseID)
	if err != nil {
		return nil, apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opExplainQuery,
		})
	}
	defer dbSession.Close()

	timeout := s.timeout
	if reqTimeout := req.Msg.GetTimeout(); reqTimeout != nil && reqTimeout.AsDuration() > 0 {
		timeout = min(reqTimeout.AsDuration(), s.timeout)
	}

	queryCtx, cancel := context.WithTimeout(ctx, timeoutWithPostgresGrace(timeout))
	defer cancel()

	result, err := dbSession.ExplainQuery(queryCtx, engine.ExplainQueryParams{
		Statement:     req.Msg.GetStatement(),
		Format:        req.Msg.GetFormat(),
		Analyze:       req.Msg.GetAnalyze(),
		Buffers:       req.Msg.GetBuffers(),
		DefaultSchema: req.Msg.GetDefaultSchema(),
		Timeout:       timeout,
	})
	if err != nil {
		return nil, apierrors.MapEngineErr(ctx, err, apierrors.ResourceCtx{
			Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opExplainQuery,
		})
	}

	return connect.NewResponse(&v1alpha1.ExplainQueryResponse{
		Plan:    result.Plan,
		Notices: result.Notices,
		Latency: durationpb.New(result.Latency),
	}), nil
}

// ValidateQuery checks a statement without running it.
func (s *Service) ValidateQuery(ctx context.Context, req *connect.Request[v1alpha1.ValidateQueryRequest]) (*connect.Response[v1alpha1.ValidateQueryResponse], error) {
	dbRes, connErr := apierrors.ParseResourceWithError(req.Msg.GetParent(), "parent", resource.ParseDatabaseName)
	if connErr != nil {
		return nil, connErr
	}

	resourceCtx := apierrors.ResourceCtx{Type: dbRes.ResourceType(), Name: dbRes.String(), Op: opValidateQuery}

	instSession, err := s.connManager.OpenInstance(ctx, dbRes.Instance())
	if err != nil {
		return nil, apierrors.MapEngineErr(ctx, err, resourceCtx)
	}
	defer instSession.Close()

	dbSession, err := instSession.OpenDatabase(ctx, dbRes.DatabaseID)
	if err != nil {
		return nil, apierrors.MapEngineErr(ctx, err, resourceCtx)
	}
	defer dbSession.Close()

	validateTimeout := min(validateTimeout, s.timeout)
	validateCtx, cancel := context.WithTimeout(ctx, timeoutWithPostgresGrace(validateTimeout))
	defer cancel()

	result, err := dbSession.ValidateQuery(validateCtx, engine.ValidateQueryParams{
		Statement:     req.Msg.GetStatement(),
		Timeout:       validateTimeout,
		DefaultSchema: req.Msg.GetDefaultSchema(),
	})
	if err != nil {
		return nil, apierrors.MapEngineErr(ctx, err, resourceCtx)
	}

	return connect.NewResponse(&v1alpha1.ValidateQueryResponse{
		Diagnostic: diagnosticToProto(result.Diagnostic),
	}), nil
}

func diagnosticToProto(diagnostic *engine.QueryDiagnostic) *v1alpha1.QueryDiagnostic {
	if diagnostic == nil {
		return nil
	}

	return &v1alpha1.QueryDiagnostic{
		Sqlstate: diagnostic.SQLState,
		Message:  diagnostic.Message,
		Detail:   diagnostic.Detail,
		Hint:     diagnostic.Hint,
		Position: diagnostic.Position,
	}
}

func timeoutWithPostgresGrace(timeout time.Duration) time.Duration {
	if timeout <= 0 {
		return timeout
	}

	grace := min(max(timeout/10, minTimeoutGrace), maxTimeoutGrace)

	return timeout + grace
}
