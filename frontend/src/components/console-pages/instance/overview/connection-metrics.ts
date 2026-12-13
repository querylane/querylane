const CONNECTION_STATES = [
  {
    className: "bg-chart-1",
    key: "activeConnections",
    label: "Active",
    short: "Active",
  },
  {
    className: "bg-muted-foreground/45",
    key: "idleConnections",
    label: "Idle",
    short: "Idle",
  },
  {
    className: "bg-chart-4",
    key: "idleInTransactionConnections",
    label: "Idle in transaction",
    short: "Idle in txn",
  },
] as const;

const MAX_APPLICATION_ROWS = 10;

export { CONNECTION_STATES, MAX_APPLICATION_ROWS };
