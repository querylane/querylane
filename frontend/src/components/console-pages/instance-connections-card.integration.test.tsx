import { create } from "@bufbuild/protobuf";
import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { InstanceConnectionsCard } from "@/components/console-pages/instance-connections-card";
import { ConnectionActivityHealthSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";

function FixtureLink({ children }: { children: ReactNode }) {
  return <a href="/activity">{children}</a>;
}
rs.mock("@tanstack/react-router", () => ({ Link: FixtureLink }));

afterEach(() => {
  cleanup();
});

test("connection ledger always shows every column without a selector", () => {
  render(
    <InstanceConnectionsCard
      activity={create(ConnectionActivityHealthSchema, {
        totalConnections: 7,
        activeConnections: 5,
        idleConnections: 2,
        maxConnections: 100,
        byApplication: [
          {
            applicationName: "api",
            activeConnections: 5,
            idleConnections: 2,
            totalConnections: 7,
          },
        ],
      })}
      instanceId="prod"
      isPending={false}
    />
  );
  const table = screen.getByRole("table");
  expect(screen.queryByRole("button", { name: "Columns" })).toBeNull();
  expect(
    within(table).getByRole("columnheader", { name: "Active" })
  ).toBeTruthy();
  expect(
    within(table).getAllByRole("cell", { name: "5" }).length
  ).toBeGreaterThan(0);
  expect(within(table).getByRole("cell", { name: "api" })).toBeTruthy();
});

test("shows the empty state when there are no client connections", () => {
  render(
    <InstanceConnectionsCard
      activity={create(ConnectionActivityHealthSchema, { maxConnections: 50 })}
      instanceId="demo"
      isPending={false}
    />
  );
  expect(screen.getByText("No client connections right now.")).toBeTruthy();
});
