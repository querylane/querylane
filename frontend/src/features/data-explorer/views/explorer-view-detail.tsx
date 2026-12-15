import { lazy, Suspense } from "react";
import { preloadTablePanel } from "@/features/data-explorer/objects/table-panels";
import { HeaderStat } from "@/features/data-explorer/objects/tag-styles";
import { formatTimestampLabel } from "@/lib/resources/format";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { View_ViewType } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { ViewHeader } from "./header";

const MaterializedViewDetail = lazy(async () => {
  preloadTablePanel("data");

  const loaded = await import("./materialized/detail");

  return {
    default: loaded.MaterializedViewDetail,
  };
});

const StandardViewContent = lazy(async () => {
  const loaded = await import("./standard");

  return {
    default: loaded.StandardViewContent,
  };
});

const ViewDetail = ({
  databaseId,
  instanceId,
  schemaName,
  view,
  viewName,
}: {
  databaseId?: string | undefined;
  instanceId?: string | undefined;
  schemaName?: string | undefined;
  view: View | undefined;
  viewName: string;
}) => {
  const header = { schemaName, view, viewName };

  if (view?.viewType === View_ViewType.MATERIALIZED) {
    return (
      <Suspense fallback={<ViewHeader {...header} loading={true} />}>
        <MaterializedViewDetail
          databaseId={databaseId}
          instanceId={instanceId}
          schemaName={schemaName}
          view={view}
          viewName={viewName}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ViewHeader
        {...header}
        stats={
          <HeaderStat
            label="Last DDL"
            value={formatTimestampLabel(view?.lastDdlTime)}
          />
        }
      />
      {view ? (
        <Suspense
          fallback={<output className="sr-only">Loading view details…</output>}
        >
          <StandardViewContent view={view} viewName={viewName} />
        </Suspense>
      ) : null}
    </div>
  );
};

export { ViewDetail };
