package sqlsvc

import (
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/querylane/querylane/backend/engine"
)

func TestTimeoutWithPostgresGrace(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		timeout time.Duration
		want    time.Duration
	}{
		{name: "disabled", timeout: 0, want: 0},
		{name: "small timeout gets minimum grace", timeout: 25 * time.Millisecond, want: 75 * time.Millisecond},
		{name: "normal timeout gets ten percent grace", timeout: 2 * time.Second, want: 2200 * time.Millisecond},
		{name: "large timeout gets capped grace", timeout: 60 * time.Second, want: 60500 * time.Millisecond},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, tt.want, timeoutWithPostgresGrace(tt.timeout))
		})
	}
}

func TestValidateReadOnlyStatementAcceptsReadQueries(t *testing.T) {
	t.Parallel()

	statements := []string{
		"SELECT id FROM public.customers LIMIT 5",
		"WITH recent AS (SELECT 1 AS id) SELECT id FROM recent",
		"VALUES (1), (2)",
		"SHOW search_path",
		"TABLE customers",
		"/* explainable */ SELECT ';' AS semicolon",
		"SELECT $$not a ; delimiter$$ AS body",
		"SELECT comment, share, start, merge FROM subscriptions ORDER BY start",
		"SELECT delete, insert, update FROM audit_log",
		"SELECT 1 AS into",
		`SELECT E'it\'s; fine' AS message`,
	}

	for _, statement := range statements {
		t.Run(statement, func(t *testing.T) {
			t.Parallel()

			require.NoError(t, validateReadOnlyStatement(statement))
		})
	}
}

func TestValidateReadOnlyStatementRejectsUnknownStarts(t *testing.T) {
	t.Parallel()

	require.Error(t, validateReadOnlyStatement("SELEC 1"))
}

func TestValidateReadOnlyStatementRejectsNonReadQueries(t *testing.T) {
	t.Parallel()

	statements := []string{
		"",
		"   ",
		"SELECT 1; SELECT 2",
		`SELECT E'it\'s; fine'; SELECT 2`,
		"INSERT INTO customers(id) VALUES (1)",
		"INSERT INTO customers(id) VALUES (1) ON CONFLICT (id) DO SELECT RETURNING id",
		"UPDATE customers SET name = 'x'",
		"DELETE FROM customers",
		"MERGE INTO customers USING updates ON false WHEN NOT MATCHED THEN INSERT DEFAULT VALUES",
		"DROP TABLE customers",
		"CREATE TABLE scratch(id int)",
		"ALTER TABLE customers ADD COLUMN scratch text",
		"TRUNCATE customers",
		"VACUUM customers",
		"CLUSTER customers",
		"REPACK customers",
		"/* leading comment */ REPACK (CONCURRENTLY) customers",
		"ALTER SUBSCRIPTION cutover REFRESH SEQUENCES",
		"ANALYZE customers",
		"CALL refresh_customers()",
		"DO $$ BEGIN RAISE NOTICE 'x'; END $$",
		"BEGIN READ ONLY",
		"COMMIT",
		"ROLLBACK",
		"START TRANSACTION READ ONLY",
		"SET search_path = public",
		"EXPLAIN SELECT 1",
		"COPY sample TO STDOUT",
		"LOCK TABLE sample",
		"RESET ALL",
		"WAIT FOR LSN '0/0306EE20'",
		"-- comment\rRESET ALL",
	}

	for _, statement := range statements {
		t.Run(strings.ReplaceAll(statement, " ", "_"), func(t *testing.T) {
			t.Parallel()

			err := validateReadOnlyStatement(statement)
			require.Error(t, err)
			require.ErrorIs(t, err, engine.ErrQueryInvalid)
		})
	}
}
