import { createElement, Fragment } from "react";
import { UnavailableNotice } from "@/components/access/permission-gate";
import { TableDataGrid } from "@/components/data-grid/table-data-grid/table-data-grid";
import type { TableDataGridProps } from "@/components/data-grid/table-data-grid/table-data-grid-types";
import { usePermissions } from "@/hooks/api/console";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

export const AuthorizedTableGrid = (props: TableDataGridProps) => {
  const reason = usePermissions().unavailableReason(
    Permission.DATA_READ,
    "Reading table rows"
  );

  if (reason === undefined) {
    return <TableDataGrid {...props} />;
  }

  const grid = (
    <div className="p-4">
      <UnavailableNotice reason={reason} title="Rows unavailable" />
    </div>
  );

  return props.children
    ? createElement(
        Fragment,
        null,
        props.children({ grid, lastFetchedLabel: "", status: "unavailable" })
      )
    : grid;
};
