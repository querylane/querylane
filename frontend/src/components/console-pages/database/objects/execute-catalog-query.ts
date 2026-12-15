import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { EXECUTE_BATCH_SIZE } from "@/components/console-pages/database/objects/catalog-fetchers";
import type { QueryRow } from "@/components/console-pages/database/objects/object-projections";
import { rowToRecord } from "@/components/console-pages/database/objects/object-projections";
import { SQLService } from "@/protogen/querylane/console/v1alpha1/sql_pb";

type OtherObjectsRowExecutor = (input: {
  parent: string;
  rowLimit: number;
  statement: string;
}) => Promise<QueryRow[]>;

const executeRows = async ({
  parent,
  rowLimit,
  signal,
  statement,
  transport,
}: {
  parent: string;
  rowLimit: number;
  signal: AbortSignal;
  statement: string;
  transport: Transport;
}) => {
  signal.throwIfAborted();

  const client = createClient(SQLService, transport);
  const rows: QueryRow[] = [];
  let columns: string[] = [];

  const responses = client.executeQuery(
    { batchSize: EXECUTE_BATCH_SIZE, parent, rowLimit, statement },
    { signal }
  );

  for await (const response of responses) {
    const { result } = response;

    if (result.case === undefined) {
      continue;
    }

    switch (result.case) {
      case "columnMetadata": {
        columns = result.value.columns.map((column) => column.columnName);

        break;
      }
      case "rowBatch": {
        const batchColumns = columns;

        rows.push(
          ...result.value.rows.map((row) => rowToRecord(batchColumns, row))
        );

        break;
      }
      case "stats": {
        break;
      }
      default: {
        assertNeverExecuteResult(result);
      }
    }
  }

  return rows;
};

const assertNeverExecuteResult = (_result: never): never => {
  throw new Error("Unexpected execute query result");
};

export type { OtherObjectsRowExecutor };

export { executeRows };
