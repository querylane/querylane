import type { InstanceSection } from "@/components/console-pages/instance/page-types";
import {
  useIsConfigManagedInstances,
  usePermissions,
} from "@/hooks/api/console";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

function useInstanceAccess() {
  const { can } = usePermissions();
  const managed = useIsConfigManagedInstances();

  return {
    managed,
    edit: !managed && can(Permission.INSTANCES_UPDATE),
    remove: !managed && can(Permission.INSTANCES_DELETE),
    connection: can(Permission.INSTANCES_CONNECTION_READ),
    activity: (visible: boolean) => visible && can(Permission.ACTIVITY_READ),
    metrics: (visible: boolean) => visible && can(Permission.METRICS_READ),
    extensions: (
      section: InstanceSection,
      connected: boolean,
      database: string
    ) =>
      section === "overview" &&
      connected &&
      database.length > 0 &&
      can(Permission.EXTENSIONS_READ),
  };
}

export { useInstanceAccess };
