import { createFileRoute } from "@tanstack/react-router";
import { BackendInstancePage } from "@/components/console-pages/instance/instance-page";

const InstanceActivityPage = () => {
  const { instanceId } = Route.useParams();

  return (
    <BackendInstancePage
      instanceId={instanceId}
      searchRoute={Route.fullPath}
      section="activity"
    />
  );
};

export const Route = createFileRoute("/instances/$instanceId/activity")({
  component: InstanceActivityPage,
});
