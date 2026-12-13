import { Eye } from "lucide-react";
import type { ReactNode } from "react";
import { ObjectDetailHeader } from "@/features/data-explorer/objects/detail-chrome";
import { isNonEmptyString } from "@/lib/value-guards";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { viewTypeLabel } from "./type-label";

function ViewHeader({
  actions,
  loading = false,
  schemaName,
  stats,
  view,
  viewName,
}: {
  actions?: ReactNode;
  loading?: boolean;
  schemaName: string | undefined;
  stats?: ReactNode;
  view: View | undefined;
  viewName: string;
}) {
  const subtitle = [viewTypeLabel(view)];

  if (isNonEmptyString(view?.owner)) {
    subtitle.push(`owner: ${view.owner}`);
  }

  const prefix = isNonEmptyString(schemaName) ? `${schemaName}.` : "";

  return (
    <ObjectDetailHeader
      actions={actions}
      icon={Eye}
      iconClassName="bg-reference-500/10 text-reference-600 dark:text-reference-400"
      stats={stats}
      subtitle={
        loading ? (
          <span role="status">Loading view details…</span>
        ) : (
          subtitle.join(" · ")
        )
      }
      title={viewName}
      titleAriaLabel={prefix + viewName}
      titlePrefix={prefix}
    />
  );
}

export { ViewHeader };
