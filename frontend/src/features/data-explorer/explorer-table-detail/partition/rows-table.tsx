import { ListCells } from "@/components/list-view/list-cells";
import { ListSortHeader } from "@/components/list-view/list-sort-header";
import {
  TableCell,
  TableHead,
  TableRow,
} from "@/components/querylane-ui/tables/cells";
import {
  Table,
  TableBody,
  TableFooter,
  TableHeader,
} from "@/components/querylane-ui/tables/table";
import { StatusBadge } from "@/components/resource-controls/status-badge";
import type { PartitionDisplayRow } from "@/features/data-explorer/explorer-table-detail/partition/model";
import type { useListColumnSelection } from "@/lib/lists/columns";
import { type ListSort, listSortDirection } from "@/lib/lists/layout";
import { cn } from "@/lib/utils";
import { PARTITION_COLUMNS } from "./columns";

function partitionShareToneClass(row: PartitionDisplayRow) {
  if (row.isDefault) {
    return "bg-warning-500";
  }

  if (row.isCurrent) {
    return "bg-positive-500";
  }

  return "bg-muted-foreground/45";
}

function PartitionRowsTable({
  columnSelection,
  rows,
  sortState,
  totalPartitionCount,
  totalRowsLabel,
  totalSizeLabel,
}: {
  columnSelection: ReturnType<typeof useListColumnSelection>;
  rows: PartitionDisplayRow[];
  sortState: { sorting: ListSort[]; setSorting: (next: ListSort[]) => void };
  totalPartitionCount: number;
  totalRowsLabel: string;
  totalSizeLabel: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow>
            {columnSelection.visibleIds.map((id) => (
              <TableHead
                aria-label={
                  PARTITION_COLUMNS.find((column) => column.id === id)?.label
                }
                aria-sort={listSortDirection(id, sortState.sorting)}
                className={cn(
                  id === "share" && "w-48",
                  (id === "rows" || id === "size") && "text-right"
                )}
                key={id}
                presentation={id === "partition" ? "inset" : undefined}
              >
                <ListSortHeader
                  id={id}
                  label={
                    PARTITION_COLUMNS.find((column) => column.id === id)
                      ?.label ?? id
                  }
                  {...sortState}
                />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.table}>
              <ListCells
                cells={{
                  partition: (
                    <TableCell presentation="inset">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-mono text-sm font-medium">
                          {row.name}
                        </span>
                        {row.isCurrent ? (
                          <StatusBadge variant="success">CURRENT</StatusBadge>
                        ) : null}
                        {row.isDefault ? (
                          <StatusBadge variant="warning">DEFAULT</StatusBadge>
                        ) : null}
                      </div>
                    </TableCell>
                  ),
                  bounds: (
                    <TableCell
                      className="max-w-[28rem] wrap-break-word whitespace-normal"
                      presentation="identifier-muted-small"
                      title={row.partitionBound}
                    >
                      {row.boundLabel}
                    </TableCell>
                  ),
                  rows: (
                    <TableCell className="text-right" presentation="identifier">
                      {row.rowsLabel}
                    </TableCell>
                  ),
                  size: (
                    <TableCell
                      className="text-right"
                      presentation="identifier-muted"
                    >
                      {row.sizeLabel}
                    </TableCell>
                  ),
                  share: (
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              row.shareWidthClassName,
                              partitionShareToneClass(row)
                            )}
                          />
                        </div>
                        <span className="w-9 text-right font-mono text-xs text-muted-foreground">
                          {row.shareLabel}
                        </span>
                      </div>
                    </TableCell>
                  ),
                }}
                order={columnSelection.visibleIds}
              />
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <ListCells
              cells={{
                partition: (
                  <TableCell presentation="inset-muted">
                    Total · {totalPartitionCount.toLocaleString()} partitions
                  </TableCell>
                ),
                bounds: <TableCell />,
                rows: (
                  <TableCell className="text-right" presentation="identifier">
                    {totalRowsLabel}
                  </TableCell>
                ),
                size: (
                  <TableCell className="text-right" presentation="identifier">
                    {totalSizeLabel}
                  </TableCell>
                ),
                share: <TableCell />,
              }}
              order={columnSelection.visibleIds}
            />
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}

export { PartitionRowsTable };
