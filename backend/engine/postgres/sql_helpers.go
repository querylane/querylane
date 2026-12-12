package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/querylane/querylane/backend/engine"
	"github.com/querylane/querylane/backend/postgreserrors"
)

// argList accumulates parameterised SQL arguments and hands out the
// corresponding $N placeholder for each. It replaces the old style of
// threading an `argIdx int` through every SQL-building function — that idiom
// kept piece-of-state in a return value, which made signatures noisy and
// off-by-one errors easy.
type argList struct {
	args []any
}

// add appends v and returns the placeholder text ("$N") that refers to it.
func (a *argList) add(v any) string {
	a.args = append(a.args, v)
	return fmt.Sprintf("$%d", len(a.args))
}

// addAll appends each value and returns one placeholder per value, in order.
func (a *argList) addAll(values []any) []string {
	out := make([]string, len(values))
	for i, v := range values {
		out[i] = a.add(v)
	}

	return out
}

// values returns the accumulated arguments ready to pass to QueryContext.
func (a *argList) values() []any {
	return a.args
}

func quoteIdent(name string) string {
	return `"` + strings.ReplaceAll(name, `"`, `""`) + `"`
}

// searchPathStatement scopes unqualified names to one schema for the current
// transaction. Every SQL console path (execute, explain, validate) uses it so
// a statement resolves names the same way it is checked.
func searchPathStatement(schema string) string {
	return "SET LOCAL search_path = " + quoteIdent(schema)
}

// columnRef returns a SQL expression that references a column for projection
// or comparison. `ctid` is a system pseudo-column referenced bare; all others
// are double-quoted to preserve case and escape embedded quotes.
func columnRef(name string) string {
	if name == ctidColumn {
		return ctidColumn
	}

	return quoteIdent(name)
}

// setStatementTimeout applies a per-statement timeout to the transaction.
// PostgreSQL accepts only integer milliseconds for statement_timeout.
func setStatementTimeout(ctx context.Context, tx *sql.Tx, d time.Duration, profile postgreserrors.Profile) error {
	stmt := statementTimeoutSQL(d)
	if _, err := tx.ExecContext(ctx, stmt); err != nil {
		return classifyQueryErrorWithProfile("set statement_timeout", err, profile)
	}

	return nil
}

func classifyQueryError(op string, err error) error {
	return classifyQueryErrorWithProfile(op, err, postgreserrors.ProfileDefault)
}

func classifySQLConsoleError(op string, err error) error {
	return classifyQueryErrorWithProfile(op, err, postgreserrors.ProfileSQLConsole)
}

func classifyQueryErrorWithProfile(op string, err error, profile postgreserrors.Profile) error {
	if err == nil {
		return nil
	}

	switch {
	case errors.Is(err, context.Canceled):
		return fmt.Errorf("%s: %w", op, engine.ErrQueryCanceled)
	case errors.Is(err, context.DeadlineExceeded):
		return fmt.Errorf("%s: %w", op, engine.ErrQueryTimeout)
	}

	if pgErr, ok := errors.AsType[*pgconn.PgError](err); ok {
		return postgreserrors.Wrap(pgErr, profile, op)
	}

	return fmt.Errorf("%s: %w", op, err)
}

// pg_settings reports statement_timeout in milliseconds. Preserve any
// tighter role/database limit, treating zero as unlimited.
func statementTimeoutSQL(d time.Duration) string {
	return fmt.Sprintf("SELECT pg_catalog.set_config('statement_timeout', LEAST(NULLIF(setting::bigint, 0), %d)::text, true) FROM pg_catalog.pg_settings WHERE name='statement_timeout'", max(int64(1), d.Milliseconds()))
}
