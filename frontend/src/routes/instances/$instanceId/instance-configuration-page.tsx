import { useParams } from "@tanstack/react-router";
import { BackendInstancePage } from "@/components/console-pages/instance/instance-page";

export const InstanceConfigurationPage = () => {
  const { instanceId } = useParams({
    from: "/instances/$instanceId/configuration",
  });

  return (
    <BackendInstancePage
      instanceId={instanceId}
      searchRoute="/instances/$instanceId/configuration"
      section="configuration"
    />
  );
};
