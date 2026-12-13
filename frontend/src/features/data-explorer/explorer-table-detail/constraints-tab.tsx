import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "@/components/querylane-ui/content/badge";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import { presentConstraintKindOptions } from "@/features/data-explorer/explorer-table-detail/inventory-options";
import { CONSTRAINT_TYPE_LABELS } from "@/features/data-explorer/explorer-table-detail/labels";
import { deriveMetadataToolbar } from "@/features/data-explorer/explorer-table-detail/metadata";
import {
  FacetFilterBar,
  MetadataTabResult,
  Pill,
  TabError,
  TabSkeleton,
} from "@/features/data-explorer/explorer-table-detail/shared-ui";
import type { useListTableConstraintsQuery } from "@/hooks/api/table/structure";
import {
  parseResourceLeafId,
  parseTableQualifiedName,
} from "@/lib/resources/parse";
import type { TableConstraint } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { ConstraintType } from "@/protogen/querylane/console/v1alpha1/table_pb";

const KEY_CONSTRAINT_TYPES = new Set<ConstraintType>([
  ConstraintType.PRIMARY_KEY,
  ConstraintType.UNIQUE,
]);

function isKeyConstraint(constraint: TableConstraint) {
  return KEY_CONSTRAINT_TYPES.has(constraint.type);
}

function isForeignKeyConstraint(constraint: TableConstraint) {
  return constraint.type === ConstraintType.FOREIGN_KEY;
}

function formatConstraintColumns(columnNames: string[]) {
  return columnNames.length > 0 ? columnNames.join(", ") : "—";
}

function parseReferencedTableTarget(referencedTable: string) {
  if (!referencedTable) {
    return null;
  }

  try {
    const { schema, table } = parseTableQualifiedName(referencedTable);

    return { label: `${schema}.${table}`, schema, table };
  } catch {
    return null;
  }
}

function ReferencedTableTarget({
  databaseId,
  instanceId,
  referencedTable,
}: {
  databaseId: string;
  instanceId: string;
  referencedTable: string;
}) {
  const target = parseReferencedTableTarget(referencedTable);

  if (!target) {
    return referencedTable ? (
      <ConstraintBadge tone="ghost">
        {parseResourceLeafId(referencedTable)}
      </ConstraintBadge>
    ) : null;
  }

  return (
    <Link
      className="inline-flex h-[18px] items-center rounded-sm font-mono text-xs text-info-700 focus-visible:ring-2 focus-visible:ring-ring dark:text-info-300"
      params={{ databaseId, instanceId }}
      search={{
        category: "tables",
        name: target.table,
        schema: target.schema,
      }}
      to="/instances/$instanceId/databases/$databaseId/explorer"
    >
      {target.label}
      <span aria-hidden="true"> ↗</span>
    </Link>
  );
}

function ConstraintBadge({
  children,
  tone = "secondary",
}: {
  children: React.ReactNode;
  tone?: "ghost" | "outline" | "secondary" | "warning" | undefined;
}) {
  const badgeTone = tone === "ghost" ? "ghost" : "default";

  return (
    <Badge
      className="h-[18px]"
      presentation="identifier"
      tone={tone === "warning" ? "constraint-warning" : badgeTone}
      variant={tone === "outline" ? "outline" : "secondary"}
    >
      {children}
    </Badge>
  );
}

function ConstraintDefinitionCell({
  constraint,
}: {
  constraint: TableConstraint;
}) {
  const definition =
    constraint.definition ||
    `${CONSTRAINT_TYPE_LABELS[constraint.type]} (${formatConstraintColumns(constraint.columnNames)})`;

  return (
    <span className="block max-w-[36rem] truncate" title={definition}>
      {definition}
    </span>
  );
}

function orderConstraintsByKind(constraints: TableConstraint[]) {
  return [
    ...constraints.filter((value) => isKeyConstraint(value)),
    ...constraints.filter((value) => isForeignKeyConstraint(value)),
    ...constraints.filter(
      (constraint) => constraint.type === ConstraintType.CHECK
    ),
    ...constraints.filter(
      (constraint) =>
        !(
          isKeyConstraint(constraint) ||
          isForeignKeyConstraint(constraint) ||
          constraint.type === ConstraintType.CHECK
        )
    ),
  ];
}

function buildConstraintInventoryColumns({
  databaseId,
  instanceId,
}: {
  databaseId: string;
  instanceId: string;
}) {
  return [
    {
      accessorFn: (row) => row.constraintName,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-mono text-xs font-semibold text-foreground">
            {row.original.constraintName || "—"}
          </span>
          {row.original.isEnforced === false ? (
            <Pill
              size="sm"
              title="PostgreSQL does not enforce this constraint for new writes"
              tone="amber"
            >
              Not enforced
            </Pill>
          ) : null}
          {row.original.isValidated === false ? (
            <Pill
              size="sm"
              title="Existing rows have not been validated against this constraint"
              tone="amber"
            >
              Not valid
            </Pill>
          ) : null}
        </div>
      ),
      header: ({ column }) => (
        <SortableHeader column={column}>Name</SortableHeader>
      ),
      id: "name",
    },
    {
      accessorFn: (row) => CONSTRAINT_TYPE_LABELS[row.type],
      cell: ({ row }) => (
        <ConstraintBadge>
          {CONSTRAINT_TYPE_LABELS[row.original.type]}
        </ConstraintBadge>
      ),
      header: ({ column }) => (
        <SortableHeader column={column}>Kind</SortableHeader>
      ),
      id: "kind",
    },
    {
      accessorFn: (row) => row.definition,
      cell: ({ row }) => <ConstraintDefinitionCell constraint={row.original} />,
      header: "Definition",
      id: "definition",
      meta: {
        cellClassName: "font-mono text-muted-foreground text-xs",
      },
    },
    {
      cell: ({ row }) =>
        isForeignKeyConstraint(row.original) ? (
          <ReferencedTableTarget
            databaseId={databaseId}
            instanceId={instanceId}
            referencedTable={row.original.referencedTable}
          />
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      enableSorting: false,
      header: "References",
      id: "references",
      meta: {
        cellClassName: "font-mono text-xs",
      },
    },
  ] satisfies DataTableColumnDef<TableConstraint>[];
}

function ConstraintsTab({
  databaseId,
  instanceId,
  query,
}: {
  databaseId: string;
  instanceId: string;
  query: ReturnType<typeof useListTableConstraintsQuery>;
}) {
  const [kindFilters, setKindFilters] = useState<string[]>([]);
  const toolbar = deriveMetadataToolbar([query]);

  if (query.error) {
    return (
      <TabError
        errors={[
          {
            endpoint: "ListTableConstraints",
            error: query.error,
            label: "Constraints",
          },
        ]}
        onRetry={toolbar.handleRetry}
        tab="constraints"
      />
    );
  }

  if (!query.data || query.isLoading) {
    return <TabSkeleton />;
  }

  const { constraints } = query.data;
  const kindFilterSet = new Set(kindFilters);

  const kindFilteredConstraints =
    kindFilterSet.size === 0
      ? constraints
      : constraints.filter((constraint) =>
          kindFilterSet.has(String(constraint.type))
        );

  return (
    <MetadataTabResult
      category="constraints"
      columns={buildConstraintInventoryColumns({ databaseId, instanceId })}
      data={orderConstraintsByKind(kindFilteredConstraints)}
      filterColumn="name"
      filterPlaceholder="Search constraints…"
      filters={
        <FacetFilterBar
          filters={[
            {
              handleSelectedValuesChange: setKindFilters,
              label: "Kind",
              options: presentConstraintKindOptions(constraints),
              selectedValues: kindFilters,
            },
          ]}
        />
      }
      hasUnfilteredData={constraints.length > 0}
      tableKey="data-explorer-table-constraints"
      toolbar={toolbar}
    />
  );
}

export { ConstraintsTab };
