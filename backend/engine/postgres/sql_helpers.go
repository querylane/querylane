package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"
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
//
// A tighter role or database statement_timeout is preserved. Both steps are
// utility statements (SHOW, SET LOCAL) on purpose: a SELECT here would take a
// snapshot, and statements that require a snapshot-free transaction (for
// example PostgreSQL 19's WAIT FOR LSN) then fail with SQLSTATE 55000.
func setStatementTimeout(ctx context.Context, tx *sql.Tx, d time.Duration, profile postgreserrors.Profile) error {
	var current string
	if err := tx.QueryRowContext(ctx, "SHOW statement_timeout").Scan(&current); err != nil {
		return classifyQueryErrorWithProfile("read statement_timeout", err, profile)
	}

	stmt := fmt.Sprintf("SET LOCAL statement_timeout = '%dms'", effectiveStatementTimeout(current, d).Milliseconds())
	if _, err := tx.ExecContext(ctx, stmt); err != nil {
		return classifyQueryErrorWithProfile("set statement_timeout", err, profile)
	}

	return nil
}

// effectiveStatementTimeout returns the lower of the requested timeout and the
// session's current setting (as SHOW prints it, e.g. "15s", "1min", "0").
// Zero means unlimited; an unparseable value keeps the requested timeout.
func effectiveStatementTimeout(current string, requested time.Duration) time.Duration {
	requested = max(requested, time.Millisecond)
	existing, ok := parsePostgresDuration(current)
	if !ok || existing <= 0 {
		return requested
	}
	return min(existing, requested)
}

// parsePostgresDuration parses a time GUC as SHOW prints it: an integer with
// an optional unit (us, ms, s, min, h, d). A bare number is milliseconds,
// statement_timeout's base unit.
func parsePostgresDuration(value string) (time.Duration, bool) {
	value = strings.TrimSpace(value)
	end := 0
	for end < len(value) && value[end] >= '0' && value[end] <= '9' {
		end++
	}
	if end == 0 {
		return 0, false
	}
	n, err := strconv.ParseInt(value[:end], 10, 64)
	if err != nil {
		return 0, false
	}
	units := map[string]time.Duration{
		"": time.Millisecond, "us": time.Microsecond, "ms": time.Millisecond,
		"s": time.Second, "min": time.Minute, "h": time.Hour, "d": 24 * time.Hour,
	}
	unit, ok := units[strings.TrimSpace(value[end:])]
	if !ok {
		return 0, false
	}
	return time.Duration(n) * unit, true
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
