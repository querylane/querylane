import { ServerInfo_ReplicationRole } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { SetupMethod } from "@/protogen/querylane/console/v1alpha1/onboarding_pb";
import {
  PolicyCommand,
  PolicyMode,
} from "@/protogen/querylane/console/v1alpha1/table_pb";

export function formatPolicyMode(mode: PolicyMode) {
  return mode === PolicyMode.RESTRICTIVE ? "Restrictive" : "Permissive";
}

export function formatPolicyCommand(command: PolicyCommand) {
  switch (command) {
    case PolicyCommand.ALL:
      return "ALL";
    case PolicyCommand.DELETE:
      return "DELETE";
    case PolicyCommand.INSERT:
      return "INSERT";
    case PolicyCommand.SELECT:
      return "SELECT";
    case PolicyCommand.UPDATE:
      return "UPDATE";
    case PolicyCommand.UNSPECIFIED:
    default:
      return "UNKNOWN";
  }
}

export function formatReplicationRole(role: ServerInfo_ReplicationRole) {
  switch (role) {
    case ServerInfo_ReplicationRole.PRIMARY:
      return "Primary";
    case ServerInfo_ReplicationRole.REPLICA:
      return "Replica";
    case ServerInfo_ReplicationRole.UNSPECIFIED:
    default:
      return "Unknown";
  }
}

export function formatSetupMethod(method: SetupMethod) {
  if (method === SetupMethod.UI_CONFIGURED) {
    return "ui_configured";
  }

  if (method === SetupMethod.MANUAL_YAML) {
    return "manual_yaml";
  }

  if (method === SetupMethod.EMBEDDED) {
    return "embedded";
  }

  return null;
}
