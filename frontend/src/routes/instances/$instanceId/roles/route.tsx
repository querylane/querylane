import { createFileRoute, Outlet } from "@tanstack/react-router";

const RolesLayoutRoute = () => <Outlet />;

export const Route = createFileRoute("/instances/$instanceId/roles")({
  component: RolesLayoutRoute,
});
