import { useState } from "react";
import { DataTable } from "@/components/ui/querylane/tables/data-table";
import { DataTableFilter } from "@/components/ui/tables/data-table/filter";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import type { ColumnRow } from "@/features/data-explorer/explorer-table-detail/column/rows";
import { IDENTITY_GENERATION_LABELS } from "@/features/data-explorer/explorer-table-detail/labels";
import type { MetadataToolbar } from "@/features/data-explorer/explorer-table-detail/metadata";
import {
  Pill,
  TableResourceEmptyState,
} from "@/features/data-explorer/explorer-table-detail/shared-ui";
import { describePostgresType } from "@/features/data-explorer/postgres/postgres-type-display";
import type { Column as TableColumn } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { GeneratedColumnKind } from "@/protogen/querylane/console/v1alpha1/table_pb";

const UNAVAILABLE_COLUMN_STATISTIC_LABEL =
  "Not available from the current column metadata API";

const columnSearchText = (row: ColumnRow) => {
  const typeMeta = describePostgresType(row.column);

  return [
    row.column.columnName,
    row.column.rawType,
    row.column.defaultValue,
    row.column.comment,
    typeMeta.category,
    typeMeta.summary,
    ...typeMeta.badges,
    ...row.fks.map((fk) => `${fk.table}.${fk.column}`),
  ]
    .join(" ")
    .toLocaleLowerCase();
};

const columnMatchesSearch = (row: ColumnRow, needle: string) =>
  columnSearchText(row).includes(needle);

const filterColumnRowsBySearch = (rows: ColumnRow[], searchValue: string) => {
  const needle = searchValue.trim().toLocaleLowerCase();

  if (!needle) {
    return rows;
  }

  return rows.filter((row) => columnMatchesSearch(row, needle));
};

const GeneratedColumnBadge = ({ column }: { column: TableColumn }) => {
  if (!column.isGenerated) {
    return null;
  }

  let label = "GENERATED";

  if (column.generatedKind === GeneratedColumnKind.STORED) {
    label = "GENERATED STORED";
  } else if (column.generatedKind === GeneratedColumnKind.VIRTUAL) {
    label = "GENERATED VIRTUAL";
  }

  return (
    <Pill size="sm" tone="emerald">
      {label}
    </Pill>
  );
};

const ColumnBadges = ({ row }: { row: ColumnRow }) => {
  const { column, fks, isIndexed } = row;
  const identityLabel = IDENTITY_GENERATION_LABELS[column.identityGeneration];

  const foreignKeyTitle = fks
    .map((fk) => `References ${fk.table}.${fk.column}`)
    .join("; ");

  const showIndexedBadge =
    isIndexed && !(column.isPrimaryKey || column.isUnique || fks.length > 0);

  return (
    <>
      {column.isPrimaryKey ? (
        <Pill size="sm" tone="amber">
          Primary key
        </Pill>
      ) : null}
      {column.isUnique ? (
        <Pill size="sm" tone="emerald">
          Unique
        </Pill>
      ) : null}
      {fks.length > 0 ? (
        <span aria-hidden="true" title={foreignKeyTitle}>
          <Pill size="sm" tone="blue">
            Foreign key
          </Pill>
        </span>
      ) : null}
      {showIndexedBadge ? (
        <Pill size="sm" tone="violet">
          Index
        </Pill>
      ) : null}
      <GeneratedColumnBadge column={column} />
      {column.isIdentity ? (
        <Pill size="sm" tone="amber">
          IDENTITY
        </Pill>
      ) : null}
      {identityLabel ? (
        <Pill size="sm" tone="amber">
          {identityLabel}
        </Pill>
      ) : null}
    </>
  );
};

const ColumnNameCell = ({ row }: { row: ColumnRow }) => {
  const { column, fks } = row;

  const foreignKeyTitle = fks
    .map((fk) => `References ${fk.table}.${fk.column}`)
    .join("; ");

  return (
    <div className="min-w-[14rem]">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-mono text-xs font-semibold text-foreground">
          {column.columnName}
        </span>
        <ColumnBadges row={row} />
      </div>
      {column.comment ? (
        <div className="mt-1 max-w-[22rem] truncate text-xs text-muted-foreground">
          {column.comment}
        </div>
      ) : null}
      {column.generationExpression ? (
        <div
          className="mt-1 max-w-[22rem] truncate font-mono text-xs text-muted-foreground"
          title={column.generationExpression}
        >
          AS {column.generationExpression}
        </div>
      ) : null}
      {foreignKeyTitle ? (
        <span className="sr-only">{foreignKeyTitle}</span>
      ) : null}
    </div>
  );
};

const ColumnInventoryTypeCell = ({ column }: { column: TableColumn }) => {
  const typeMeta = describePostgresType(column);

  const badgesLabel =
    typeMeta.badges.length > 0 ? ` ${typeMeta.badges.join(" · ")}.` : "";

  return (
    <span
      className="font-mono text-xs text-muted-foreground"
      title={`${typeMeta.category}.${badgesLabel} ${typeMeta.summary}`}
    >
      {typeMeta.displayType}
      <span className="sr-only">
        {`. ${typeMeta.category}.${badgesLabel} ${typeMeta.summary}`}
      </span>
    </span>
  );
};

const ColumnNullFraction = ({ column }: { column: TableColumn }) =>
  column.isNullable ? <UnavailableColumnStatistic /> : "0%";

const UnavailableColumnStatistic = () => (
  <span title={UNAVAILABLE_COLUMN_STATISTIC_LABEL}>
    <span aria-hidden="true">-</span>
    <span className="sr-only">{UNAVAILABLE_COLUMN_STATISTIC_LABEL}</span>
  </span>
);

const UnavailableColumnStatisticHeader = ({
  children,
}: {
  children: React.ReactNode;
}) => <span title={UNAVAILABLE_COLUMN_STATISTIC_LABEL}>{children}</span>;

const columnInventoryColumns: DataTableColumnDef<ColumnRow>[] = [
  {
    accessorFn: (row) => row.column.ordinalPosition,
    header: () => (
      <span>
        <span aria-hidden="true">#</span>
        <span className="sr-only">Ordinal position</span>
      </span>
    ),
    id: "ordinalPosition",
    meta: {
      cellClassName: "w-12 font-mono text-muted-foreground text-xs",
      headerClassName: "w-12",
    },
  },
  {
    accessorFn: (row) => row.column.columnName,
    cell: ({ row }) => <ColumnNameCell row={row.original} />,
    header: ({ column }) => (
      <SortableHeader column={column}>Column</SortableHeader>
    ),
    id: "columnName",
    meta: {
      cellClassName: "align-top",
    },
  },
  {
    accessorFn: (row) => row.column.rawType,
    cell: ({ row }) => <ColumnInventoryTypeCell column={row.original.column} />,
    header: ({ column }) => (
      <SortableHeader column={column}>Type</SortableHeader>
    ),
    id: "type",
    meta: {
      cellClassName: "align-top",
    },
  },
  {
    accessorFn: (row) => row.column.isNullable,
    cell: ({ row }) => (row.original.column.isNullable ? "YES" : "NO"),
    header: "Nullable",
    id: "nullable",
    meta: {
      cellClassName: "font-mono text-muted-foreground text-xs",
    },
  },
  {
    accessorFn: (row) => row.column.defaultValue,
    cell: ({ row }) => {
      const { defaultValue } = row.original.column;

      return defaultValue ? (
        <span title={defaultValue}>{defaultValue}</span>
      ) : (
        "-"
      );
    },
    header: "Default",
    id: "default",
    meta: {
      cellClassName:
        "max-w-[18rem] truncate font-mono text-muted-foreground text-xs",
    },
  },
  {
    cell: () => <UnavailableColumnStatistic />,
    enableSorting: false,
    header: () => (
      <UnavailableColumnStatisticHeader>
        Storage
      </UnavailableColumnStatisticHeader>
    ),
    id: "storage",
    meta: {
      cellClassName: "font-mono text-muted-foreground text-xs",
    },
  },
  {
    cell: () => <UnavailableColumnStatistic />,
    enableSorting: false,
    header: () => (
      <UnavailableColumnStatisticHeader>
        Distinct
      </UnavailableColumnStatisticHeader>
    ),
    id: "distinct",
    meta: {
      cellClassName: "text-right font-mono text-xs",
      headerClassName: "text-right",
    },
  },
  {
    cell: ({ row }) => <ColumnNullFraction column={row.original.column} />,
    enableSorting: false,
    header: "Null %",
    id: "nullFraction",
    meta: {
      cellClassName: "text-right font-mono text-xs",
      headerClassName: "text-right",
    },
  },
  {
    cell: () => <UnavailableColumnStatistic />,
    enableSorting: false,
    header: () => (
      <UnavailableColumnStatisticHeader>
        Avg width
      </UnavailableColumnStatisticHeader>
    ),
    id: "averageWidth",
    meta: {
      cellClassName: "text-right font-mono text-muted-foreground text-xs",
      headerClassName: "text-right",
    },
  },
];

const ColumnsInventoryTable = ({
  filters,
  hasUnfilteredRows,
  rows,
  toolbar,
}: {
  filters: React.ReactNode;
  hasUnfilteredRows: boolean;
  rows: ColumnRow[];
  toolbar: MetadataToolbar;
}) => {
  const [searchValue, setSearchValue] = useState("");

  if (!hasUnfilteredRows) {
    return <TableResourceEmptyState category="columns" toolbar={toolbar} />;
  }

  const visibleRows = filterColumnRowsBySearch(rows, searchValue);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <DataTable
        columns={columnInventoryColumns}
        data={visibleRows}
        density="metadata"
        emptyResourceName="columns"
        isRefreshing={toolbar.isRefreshing}
        lastFetchedLabel={toolbar.lastFetchedLabel}
        onRefresh={toolbar.handleRefresh}
        tableKey="data-explorer-table-columns"
        toolbarFilters={
          <>
            <DataTableFilter
              onChange={setSearchValue}
              placeholder="Search columns…"
              value={searchValue}
            />
            {filters}
            <span className="ms-auto text-xs text-muted-foreground">
              Catalog metadata
            </span>
          </>
        }
      />
    </div>
  );
};

export { ColumnsInventoryTable };
