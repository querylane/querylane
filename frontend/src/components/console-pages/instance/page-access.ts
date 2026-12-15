import {
  useIsConfigManagedInstances,
  usePermissions,
} from "@/hooks/api/console";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const useInstanceAccess = () => {
  const { can, unavailableReason } = usePermissions();
  const managed = useIsConfigManagedInstances();

  return {
    managed,
    edit: !managed && can(Permission.INSTANCES_UPDATE),
    remove: !managed && can(Permission.INSTANCES_DELETE),
    connection: can(Permission.INSTANCES_CONNECTION_READ),
    activity: can(Permission.ACTIVITY_READ),
    activityUnavailable: unavailableReason(
      Permission.ACTIVITY_READ,
      "Live health and connection data"
    ),
    metrics: can(Permission.METRICS_READ),
    metricsUnavailable: unavailableReason(
      Permission.METRICS_READ,
      "Viewing historical metrics"
    ),
    extensions: can(Permission.EXTENSIONS_READ),
  };
};

export { useInstanceAccess };
