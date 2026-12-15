import type { TableCell } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const READ_CELL_MAX_BYTES = 67_108_864n;

type FetchFullCell = (fullValueToken: string) => Promise<TableCell | undefined>;

const cellNeedsFullValue = (cell: TableCell | undefined) =>
  cell?.truncated === true;

const resolveFullCell = async (
  cell: TableCell | undefined,
  fetchFullCell: FetchFullCell | undefined
) => {
  if (!(cell && cellNeedsFullValue(cell))) {
    return cell;
  }

  if (cell.fullValueToken === "" || !fetchFullCell) {
    throw new Error("Only a preview of this value is available");
  }

  const full = await fetchFullCell(cell.fullValueToken);

  if (full === undefined || full.truncated) {
    throw new Error("Value exceeds the maximum fetchable size");
  }

  return full;
};

const resolveRowCells = async (
  cells: Map<string, TableCell | undefined>,
  fetchFullCell: FetchFullCell | undefined
) => {
  const entries = await Promise.all(
    [...cells.entries()].map(
      async ([columnName, cell]) =>
        [columnName, await resolveFullCell(cell, fetchFullCell)] as const
    )
  );

  return new Map(entries);
};

export {
  cellNeedsFullValue,
  type FetchFullCell,
  READ_CELL_MAX_BYTES,
  resolveFullCell,
  resolveRowCells,
};
