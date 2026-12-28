import { create } from "@bufbuild/protobuf";
import { expect, test } from "@rstest/core";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { toast } from "@ui-sdk/react/toast";
import { Toaster } from "@/components/ui/feedback/toast";
import { TooltipProvider } from "@/components/ui/overlays/tooltip";
import {
  requestAgentApproval,
  useAgentAccessStore,
} from "@/features/user-settings/agent-access";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { ConsoleService } from "@/protogen/querylane/console/v1alpha1/console_pb";
import { TableDataService } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { TableService } from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  RefreshMaterializedViewMode,
  View_ViewType,
  ViewSchema,
  ViewService,
} from "@/protogen/querylane/console/v1alpha1/view_pb";
import { createQueryWrapper } from "@/test/query-providers.test-utils";
import {
  registerRpcHandlers,
  unaryRpc,
} from "../../../../quality/testing/connect.test-utils";
import { ViewDetail } from "./explorer-view-detail";

const viewName = "daily_revenue";
const name = `instances/prod/databases/app/schemas/public/views/${viewName}`;
const protectedActions = ["Refresh normally", "Refresh concurrently"] as const;

test("both materialized-view refresh modes stay visible to humans but cannot be run by an agent", async () => {
  const user = userEvent.setup();
  const requestedModes: RefreshMaterializedViewMode[] = [];

  registerRpcHandlers(
    unaryRpc(ConsoleService.method.getConsoleConfig, () => ({
      effectivePermissions: [Permission.DATA_READ, Permission.VIEWS_REFRESH],
    })),
    unaryRpc(TableService.method.listTableColumns, () => ({})),
    unaryRpc(TableService.method.listTableConstraints, () => ({})),
    unaryRpc(TableService.method.listTableIndexes, () => ({
      indexes: [
        {
          displayName: "daily_revenue_key",
          isUnique: true,
          isValid: true,
        },
      ],
    })),
    unaryRpc(TableDataService.method.readRows, () => ({})),
    unaryRpc(ViewService.method.listViewDependencies, () => ({})),
    unaryRpc(ViewService.method.refreshMaterializedView, ({ mode }) => {
      requestedModes.push(mode);

      return {};
    })
  );

  const agent = createAgent({
    allow: async (action, { signal }) =>
      await requestAgentApproval(action, signal),
  });

  const { wrapper, queryClient } = createQueryWrapper();

  useAgentAccessStore.getState().setEnabled(true);

  const view = render(
    <TooltipProvider>
      <Toaster />
      <ViewDetail
        databaseId="app"
        instanceId="prod"
        schemaName="public"
        view={create(ViewSchema, {
          displayName: viewName,
          isPopulated: true,
          name,
          viewType: View_ViewType.MATERIALIZED,
        })}
        viewName={viewName}
      />
    </TooltipProvider>,
    { wrapper }
  );

  try {
    const refresh = await waitFor(() => {
      const button = screen.getByRole("button", {
        name: "Refresh materialized view",
      });

      expect(button.getAttribute("aria-disabled")).not.toBe("true");

      return button;
    });

    await user.click(refresh);

    await screen.findByRole("button", { name: "Refresh concurrently" });

    await Promise.all(
      protectedActions.map(async (label) => {
        expect(screen.getByRole("button", { name: label })).toBeTruthy();

        const matches = await agent.query({ text: label });

        if (!Array.isArray(matches)) {
          throw new TypeError(`Agent could not locate ${label}`);
        }

        const action = matches.find((candidate) => candidate.label === label);

        expect(action?.confirm).toContain("refresh this view manually");

        const result = await agent.act({
          steps: [{ ref: label, action: "press" }],
        });

        expect(result.ok).toBe(false);
      })
    );

    expect(useAgentAccessStore.getState().approval).toBeNull();
    expect(requestedModes).toEqual([]);

    await user.click(
      screen.getByRole("button", { name: "Refresh concurrently" })
    );

    expect(
      await screen.findByText("Materialized view refreshed")
    ).not.toBeNull();

    expect(requestedModes).toEqual([RefreshMaterializedViewMode.CONCURRENT]);
  } finally {
    view.unmount();

    toast.dismiss();

    useAgentAccessStore.getState().setEnabled(false);

    await queryClient.cancelQueries();

    queryClient.clear();
  }
});
