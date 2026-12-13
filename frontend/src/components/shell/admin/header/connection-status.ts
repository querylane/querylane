export type ConnectionStatus = "connected" | "disconnected" | "error";

export function getConnectionStatusClass(status: ConnectionStatus) {
  if (status === "connected") {
    return "bg-success";
  }

  if (status === "error") {
    return "bg-destructive";
  }

  return "bg-muted-foreground/50";
}

export function getDisabledReason(status?: ConnectionStatus) {
  if (status === "connected") {
    return null;
  }

  if (status === "error") {
    return "Connection error";
  }

  return "Instance is offline";
}
