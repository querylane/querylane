import type { ComponentProps } from "react";
import { TableDataGrid } from "@/components/data-grid/table-data-grid/table-data-grid";
import { UnavailableNotice } from "@/components/permission-gate";
import { usePermissions } from "@/hooks/api/console";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

// Keep the schema tabs mounted without issuing a live read for catalog-only access.
export function AuthorizedTableGrid(
  props: ComponentProps<typeof TableDataGrid>
) {
  // Only a known denial swaps the grid out. While permissions load (or if the
  // config request fails) the grid renders and the server decides; returning
  // nothing here would blank the whole surface the grid's children build.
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
  return props.children ? props.children({ grid, lastFetchedLabel: "" }) : grid;
}
