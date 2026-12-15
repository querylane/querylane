import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { View_ViewType } from "@/protogen/querylane/console/v1alpha1/view_pb";

export const viewTypeLabel = (view: View | undefined) => {
  if (!view) {
    return "View";
  }

  return view.viewType === View_ViewType.MATERIALIZED
    ? "Materialized view"
    : "View";
};
