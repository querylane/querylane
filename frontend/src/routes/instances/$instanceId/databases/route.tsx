import { createFileRoute, Outlet } from "@tanstack/react-router";

const DatabasesLayoutRoute = () => <Outlet />;

export const Route = createFileRoute("/instances/$instanceId/databases")({
  component: DatabasesLayoutRoute,
});
