import type { ComponentProps } from "react";
import { createElement, Fragment } from "react";
import { UnavailableNotice } from "@/components/access/permission-gate";
import { TableDataGrid } from "@/components/data-grid/table-data-grid/table-data-grid";
import { usePermissions } from "@/hooks/api/console";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

export const AuthorizedTableGrid = (
  props: ComponentProps<typeof TableDataGrid>
) => {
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
        props.children({ grid, lastFetchedLabel: "" })
      )
    : grid;
};
