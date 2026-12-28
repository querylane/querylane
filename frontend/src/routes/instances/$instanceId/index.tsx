import { createFileRoute } from "@tanstack/react-router";
import { BackendInstancePage } from "@/components/console-pages/instance/instance-page";

const InstancePage = () => {
  const { instanceId } = Route.useParams();

  return (
    <BackendInstancePage
      instanceId={instanceId}
      searchRoute={Route.fullPath}
      section="overview"
    />
  );
};

export const Route = createFileRoute("/instances/$instanceId/")({
  component: InstancePage,
});
