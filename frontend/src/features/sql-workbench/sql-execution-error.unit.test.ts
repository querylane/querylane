import { Code } from "@connectrpc/connect";
import { describe, expect, test } from "@rstest/core";
import {
  canRetrySqlExecution,
  describeSqlExecutionError,
} from "@/features/sql-workbench/sql-execution-error";
import type { AppUiError, AppUiErrorPostgres } from "@/lib/ui-error-types";
import {
  PostgreSqlErrorKind,
  PostgreSqlErrorRetryGuidance,
} from "@/protogen/querylane/console/v1alpha1/errors_pb";

const BASE_POSTGRES: AppUiErrorPostgres = {
  conditionName: null,
  kind: PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_FAILED_PRECONDITION,
  operation: null,
  retryGuidance:
    PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_AFTER_CORRECTION,
  serverFields: {},
  sqlstate: null,
  sqlstateClass: null,
};

function buildPostgresError(
  postgres: Partial<AppUiErrorPostgres> | null
): AppUiError {
  return {
    blockingReason: null,
    code: null,
    codeLabel: null,
    connectDomain: null,
    connectReason: null,
    context: {},
    details: [],
    manualRetryable: false,
    message: "execute query: postgres SQLSTATE 25006",
    metadata: {},
    originalError: null,
    postgres: postgres ? { ...BASE_POSTGRES, ...postgres } : null,
    rawMessage: "execute query: postgres SQLSTATE 25006",
    retryGuidance: null,
    source: "query",
    stack: null,
    summary: "PostgreSQL read_only_sql_transaction during execute query",
    technicalDetails: "",
    title: "PostgreSQL rejected the request",
    unexpectedResponse: null,
  };
}

describe("describeSqlExecutionError", () => {
  test("rewrites the read-only transaction rejection into workbench copy", () => {
    const error = describeSqlExecutionError(
      buildPostgresError({
        conditionName: "read_only_sql_transaction",
        sqlstate: "25006",
      })
    );
    expect(error.title).toBe("Statement needs write access");
    expect(error.summary).toContain("read-only transaction");
    expect(error.retryGuidance).not.toBeNull();
  });

  test("leads with the server message, detail and hint when the backend sent them", () => {
    const error = describeSqlExecutionError(
      buildPostgresError({
        conditionName: "undefined_column",
        serverFields: {
          hint: 'Perhaps you meant to reference the column "orders.placed_at".',
          message: 'column "created_at" does not exist',
        },
        sqlstate: "42703",
      })
    );
    expect(error.title).toBe('column "created_at" does not exist');
    expect(error.summary).toBe("PostgreSQL error 42703");
    expect(error.retryGuidance).toContain("placed_at");
  });

  test("leaves postgres errors without client fields untouched", () => {
    const input = buildPostgresError({
      conditionName: "undefined_table",
      sqlstate: "42P01",
    });
    expect(describeSqlExecutionError(input)).toBe(input);
  });

  test("leaves non-postgres errors untouched", () => {
    const input = buildPostgresError(null);
    expect(describeSqlExecutionError(input)).toBe(input);
  });
});

describe("canRetrySqlExecution", () => {
  test("hides retry for statement errors that need an edit first", () => {
    const error = {
      ...buildPostgresError({ sqlstate: "42703" }),
      manualRetryable: true,
    };
    expect(canRetrySqlExecution(error)).toBe(false);
  });

  test("keeps retry for transient failures", () => {
    const error = {
      ...buildPostgresError({
        retryGuidance:
          PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_IMMEDIATELY,
        sqlstate: "40001",
      }),
      manualRetryable: true,
    };
    expect(canRetrySqlExecution(error)).toBe(true);
  });
});

describe("server-rejected statements", () => {
  test("show the server's reason and do not offer a retry", () => {
    const reason =
      "DELETE statements are not allowed: the SQL workbench is read-only. Start with SELECT, WITH, VALUES, TABLE or SHOW.";
    const rejected: AppUiError = {
      ...buildPostgresError(null),
      code: Code.InvalidArgument,
      manualRetryable: true,
      message: reason,
      title: "Request rejected",
    };

    const described = describeSqlExecutionError(rejected);

    expect(described.title).toBe("Statement not run");
    expect(described.summary).toBe(reason);
    expect(canRetrySqlExecution(described)).toBe(false);
  });

  test("leave PostgreSQL errors to the PostgreSQL presentation", () => {
    const postgresError: AppUiError = {
      ...buildPostgresError({
        serverFields: { message: 'relation "users" does not exist' },
        sqlstate: "42P01",
      }),
      code: Code.InvalidArgument,
    };

    expect(describeSqlExecutionError(postgresError).title).toBe(
      'relation "users" does not exist'
    );
  });
});
