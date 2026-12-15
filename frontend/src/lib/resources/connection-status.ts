import { Instance_ConnectionState } from "@/protogen/querylane/console/v1alpha1/instance_pb";

type DbConnectionStatus = "connected" | "disconnected" | "error";

export const toConnectionStatus = (state: Instance_ConnectionState) => {
  if (state === Instance_ConnectionState.ACTIVE) {
    return "connected";
  }

  if (state === Instance_ConnectionState.ERROR) {
    return "error";
  }

  return "disconnected";
};

export type { DbConnectionStatus };
