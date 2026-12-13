import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

import { LoginCell, NameCell } from "./directory-cells";

function connLimitLabel(limit: number) {
  return limit < 0 ? "∞" : String(limit);
}

const COLUMNS: DataTableColumnDef<Role>[] = [
  {
    accessorKey: "roleName",
    cell: ({ row }) => <NameCell role={row.original} />,
    header: ({ column }) => (
      <SortableHeader column={column}>Role</SortableHeader>
    ),
    meta: { headerClassName: "pl-3", label: "Role" },
  },
  {
    cell: ({ row }) => <LoginCell role={row.original} />,
    accessorFn: (role) => role.attributes?.canLogin ?? false,
    header: "Login",
    id: "login",
  },
  {
    accessorFn: (role) => role.attributes?.connectionLimit ?? -1,
    cell: ({ row }) => (
      <span className="font-mono tabular-nums">
        {connLimitLabel(row.original.attributes?.connectionLimit ?? -1)}
      </span>
    ),
    header: ({ column }) => (
      <SortableHeader column={column}>Conn limit</SortableHeader>
    ),
    id: "connLimit",
    meta: { label: "Conn limit" },
    sortFn: "basic",
  },
];

export { COLUMNS };
