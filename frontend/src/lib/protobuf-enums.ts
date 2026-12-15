import { ServerInfo_ReplicationRole } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { SetupMethod } from "@/protogen/querylane/console/v1alpha1/onboarding_pb";
import {
  PolicyCommand,
  PolicyMode,
} from "@/protogen/querylane/console/v1alpha1/table_pb";

const formatPolicyMode = (mode: PolicyMode) =>
  mode === PolicyMode.RESTRICTIVE ? "Restrictive" : "Permissive";

const policyLabels: Readonly<Record<number, string>> = {
  [PolicyCommand.UNSPECIFIED]: "UNKNOWN",
  [PolicyCommand.ALL]: "ALL",
  [PolicyCommand.DELETE]: "DELETE",
  [PolicyCommand.INSERT]: "INSERT",
  [PolicyCommand.SELECT]: "SELECT",
  [PolicyCommand.UPDATE]: "UPDATE",
} satisfies Record<PolicyCommand, string>;

const replicationRoles: Readonly<Record<number, string>> = {
  [ServerInfo_ReplicationRole.UNSPECIFIED]: "Unknown",
  [ServerInfo_ReplicationRole.PRIMARY]: "Primary",
  [ServerInfo_ReplicationRole.REPLICA]: "Replica",
} satisfies Record<ServerInfo_ReplicationRole, string>;

const formatPolicyCommand = (command: PolicyCommand) =>
  policyLabels[command] ?? "UNKNOWN";

const formatReplicationRole = (role: ServerInfo_ReplicationRole) =>
  replicationRoles[role] ?? "Unknown";

const formatSetupMethod = (method: SetupMethod) => {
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
};

export {
  formatPolicyCommand,
  formatPolicyMode,
  formatReplicationRole,
  formatSetupMethod,
};
