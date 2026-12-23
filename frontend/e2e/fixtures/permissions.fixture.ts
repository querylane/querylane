import { create } from "@bufbuild/protobuf";
import type { Page } from "playwright/test";
import { Permission } from "../../src/protogen/querylane/authz/v1alpha1/authorization_pb";
import {
  AppDatabaseStatus_State,
  ConsoleService,
  GetConsoleConfigResponseSchema,
  InstanceManagementMode,
} from "../../src/protogen/querylane/console/v1alpha1/console_pb";
import { serveService } from "../visual/connect-rpc.test-utils";

const adminGrants = Object.values(Permission).filter(
  (value): value is Permission =>
    typeof value === "number" && value !== Permission.UNSPECIFIED
);

const demoGrants = [
  Permission.INSTANCES_READ,
  Permission.ACTIVITY_READ,
  Permission.METRICS_READ,
  Permission.CATALOG_READ,
] satisfies Permission[];

const dataViewerGrants = [
  Permission.INSTANCES_READ,
  Permission.CATALOG_READ,
  Permission.DATA_READ,
] satisfies Permission[];

const instanceViewerGrants = [Permission.INSTANCES_READ] satisfies Permission[];

const registrationGrants = {
  createOnly: [Permission.INSTANCES_CREATE],
  registerOnly: [Permission.INSTANCES_CREATE, Permission.INSTANCES_TEST],
} satisfies Record<string, Permission[]>;

const serveRestrictedConsole = async (
  page: Page,
  effectivePermissions: Permission[],
  { configManaged = true, publicDemo = false } = {}
) => {
  await serveService(page, ConsoleService, {
    getConsoleConfig: () =>
      create(GetConsoleConfigResponseSchema, {
        databaseStatus: {
          schemaVersion: 1,
          state: AppDatabaseStatus_State.READY,
        },
        effectivePermissions,
        instanceManagementMode: configManaged
          ? InstanceManagementMode.CONFIG
          : InstanceManagementMode.API,
        publicDemo,
      }),
  });
};

export {
  adminGrants,
  dataViewerGrants,
  demoGrants,
  instanceViewerGrants,
  registrationGrants,
  serveRestrictedConsole,
};
