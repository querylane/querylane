import type { ReactNode } from "react";
import { COLUMNS } from "@/components/console-pages/role/directory/directory-columns";
import { SearchEmptyState } from "@/components/section-feedback/search-empty-state";
import { DataTable } from "@/components/ui/tables/data-table/data-table";
import type { useListColumnSelection } from "@/lib/lists/columns";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

function hasNoMatchingRoles(visibleRoleCount: number, roleCount: number) {
  return visibleRoleCount === 0 && roleCount > 0;
}

function RolesDetailsContent({
  columnSelection,
  error,
  filter,
  isPending,
  onFilterChange,
  onOpenRole,
  partial,
  roleCount,
  roles,
}: {
  columnSelection: ReturnType<typeof useListColumnSelection>;
  error: unknown;
  filter: string;
  isPending: boolean;
  onFilterChange: (value: string) => void;
  onOpenRole: (role: Role) => void;
  partial: boolean;
  roleCount: number;
  roles: Role[];
}) {
  let body: ReactNode;

  if (isPending) {
    body = (
      <p className="text-sm text-muted-foreground" role="status">
        Loading matching roles…
      </p>
    );
  } else if (Boolean(error)) {
    body = (
      <p className="text-sm text-destructive" role="alert">
        Could not load matching roles.
      </p>
    );
  } else if (hasNoMatchingRoles(roles.length, roleCount)) {
    body = <SearchEmptyState resourceName="roles" />;
  } else {
    body = (
      <DataTable
        columnSelection={columnSelection}
        columns={COLUMNS}
        data={roles}
        emptyResourceName="roles"
        filterColumn="roleName"
        filterValue={filter}
        initialSorting={[{ desc: false, id: "roleName" }]}
        onFilterChange={onFilterChange}
        onRowClick={onOpenRole}
        tableKey="instance-roles"
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {body}
      {partial ? (
        <p className="text-xs text-muted-foreground" role="status">
          Showing the first 5,000 matching roles. Refine your search to narrow
          the results.
        </p>
      ) : null}
    </div>
  );
}

export { RolesDetailsContent };
