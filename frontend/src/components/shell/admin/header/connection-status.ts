export type ConnectionStatus = "connected" | "disconnected" | "error";

export const getConnectionStatusClass = (status: ConnectionStatus) => {
  if (status === "connected") {
    return "bg-success";
  }

  if (status === "error") {
    return "bg-destructive";
  }

  return "bg-muted-foreground/50";
};

export const getDisabledReason = (status?: ConnectionStatus) => {
  if (status === "connected") {
    return null;
  }

  if (status === "error") {
    return "Connection error";
  }

  return status === "disconnected"
    ? "Instance is offline"
    : "The instance connection couldn't be verified.";
};
