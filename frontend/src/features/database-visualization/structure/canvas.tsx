import { LoaderCircle } from "lucide-react";
import type { ReactElement } from "react";
import { lazy, Suspense } from "react";
import { Card, CardContent } from "@/components/ui/querylane/content/card/card";
import {
  CardHeader,
  CardTitle,
} from "@/components/ui/querylane/content/card/heading";
import type { VisualizationDirection } from "../database-visualization-store";
import type {
  VisualizationEdge,
  VisualizationNavigation,
  VisualizationNode,
} from "../graph-model";

const FlowCanvas = lazy(
  async () =>
    await import("@/features/database-visualization/flow-canvas").then(
      (module) => ({
        default: module.FlowCanvas,
      })
    )
);

const DatabaseMapLoadingCard = () => (
  <Card>
    <CardHeader>
      <CardTitle className="flex items-center" presentation="section">
        <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />{" "}
        Loading database map
      </CardTitle>
    </CardHeader>
    <CardContent presentation="description">
      Collecting catalog metadata in the browser.
    </CardContent>
  </Card>
);

const DatabaseMapCanvas = ({
  actionPanel,
  className,
  direction,
  edges,
  isLoading,
  nodes,
  onNavigate,
  onSelectNode,
  selectedNodeId,
}: {
  actionPanel?: ReactElement | undefined;
  className?: string | undefined;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  isLoading: boolean;
  nodes: VisualizationNode[];
  onNavigate: (navigation: VisualizationNavigation) => void;
  onSelectNode: (nodeId: string) => void;
  selectedNodeId: string | null | undefined;
}) =>
  isLoading && nodes.length <= 1 ? (
    <DatabaseMapLoadingCard />
  ) : (
    <Suspense fallback={<DatabaseMapLoadingCard />}>
      <FlowCanvas
        actionPanel={actionPanel}
        className={className}
        density="compact"
        direction={direction}
        edges={edges}
        nodes={nodes}
        onNavigate={onNavigate}
        onSelectNode={onSelectNode}
        selectedNodeId={selectedNodeId}
      />
    </Suspense>
  );

export { DatabaseMapCanvas };
