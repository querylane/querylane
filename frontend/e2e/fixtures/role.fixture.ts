import { create, type MessageInitShape } from "@bufbuild/protobuf";
import type { ServiceImpl } from "@connectrpc/connect";
import {
  DatabaseSchema,
  type DatabaseService,
  GetDatabaseResponseSchema,
  ListDatabasesResponseSchema,
} from "../../src/protogen/querylane/console/v1alpha1/database_pb";
import {
  DefaultPrivilegeObjectType,
  GrantObjectType,
  ListPublicGrantsResponseSchema,
  ListRoleDefaultPrivilegesResponseSchema,
  ListRoleGrantsResponseSchema,
  ListRoleOwnedObjectsResponseSchema,
  ListRolesResponseSchema,
  type ObjectGrantSchema,
  type OwnedObjectSchema,
  type RoleDefaultPrivilegeSchema,
  RoleSchema,
  type RoleService,
} from "../../src/protogen/querylane/console/v1alpha1/role_pb";

const ROLE_FIXTURE_INSTANCE_ID = "production";
const INSTANCE = `instances/${ROLE_FIXTURE_INSTANCE_ID}`;

type GrantInit = MessageInitShape<typeof ObjectGrantSchema>;

type OwnedObjectInit = MessageInitShape<typeof OwnedObjectSchema>;

type DefaultPrivilegeInit = MessageInitShape<typeof RoleDefaultPrivilegeSchema>;

type RoleInit = MessageInitShape<typeof RoleSchema>;

interface RoleDatabaseAccess {
  defaultPrivileges?: DefaultPrivilegeInit[];
  grants?: GrantInit[];
  ownedObjects?: OwnedObjectInit[];
}

interface RoleFixture {
  access: Record<string, RoleDatabaseAccess>;
  databases: string[];
  publicGrants: Record<string, GrantInit[]>;
  roles: RoleInit[];
}

function membership(roleName: string) {
  return {
    grantor: "postgres",
    grantorRole: `${INSTANCE}/roles/postgres`,
    inheritOption: true,
    role: `${INSTANCE}/roles/${roleName}`,
    roleName,
    setOption: true,
  };
}

function role({
  attributes = {},
  comment = "Primary application login role.",
  isSystemRole = false,
  memberOf = [],
  roleName,
}: {
  attributes?: NonNullable<RoleInit["attributes"]>;
  comment?: string;
  isSystemRole?: boolean;
  memberOf?: string[];
  roleName: string;
}) {
  return {
    attributes: {
      canLogin: true,
      connectionLimit: -1,
      inheritsByDefault: true,
      ...attributes,
    },
    comment,
    isSystemRole,
    memberOf: memberOf.map((value) => membership(value)),
    name: `${INSTANCE}/roles/${roleName}`,
    roleName,
  };
}

function schemaGrant(schemaName: string, privilege: string) {
  return { objectType: GrantObjectType.SCHEMA, privilege, schemaName };
}

function ownedDatabase(id: string) {
  return { objectName: id, objectType: GrantObjectType.DATABASE };
}

const ROLES_TABLE_ROLES = [
  role({
    attributes: { canCreateDatabase: true, isSuperuser: true },
    memberOf: ["pg_read_all_data"],
    roleName: "postgres",
  }),
  role({ memberOf: ["app_writer"], roleName: "app_user" }),
];

const ACCESS_MAP_ROLES = [
  role({ attributes: { isSuperuser: true }, roleName: "cloud_admin" }),
  role({ roleName: "app_owner" }),
  role({ memberOf: ["app_owner"], roleName: "app_readwrite" }),
  role({ roleName: "app_readonly" }),
  role({ memberOf: ["app_readonly"], roleName: "analytics_reader" }),
  role({ memberOf: ["app_owner"], roleName: "deploy_bot" }),
  role({
    attributes: { canLogin: false },
    memberOf: ["pg_monitor"],
    roleName: "dba_admins",
  }),
  role({
    attributes: { canLogin: false },
    isSystemRole: true,
    roleName: "pg_monitor",
  }),
];

function accessMapFixture(
  overrides: Partial<RoleFixture> & { extraDirectGrantCount?: number } = {}
) {
  const { extraDirectGrantCount = 0, ...rest } = overrides;

  return {
    access: {
      "analytics_reader@billing": {
        grants: [
          {
            objectName: "billing",
            objectType: GrantObjectType.DATABASE,
            privilege: "SELECT on invoices, payments",
          },
        ],
      },
      "app_owner@auth": { ownedObjects: [ownedDatabase("auth")] },
      "app_owner@billing": { ownedObjects: [ownedDatabase("billing")] },
      "app_owner@logistics": { ownedObjects: [ownedDatabase("logistics")] },
      "app_readonly@logistics": {
        defaultPrivileges: [
          {
            creatorRole: `${INSTANCE}/roles/app_owner`,
            creatorRoleName: "app_owner",
            objectType: DefaultPrivilegeObjectType.TABLES,
            privilege: "SELECT",
            schemaName: "shipping",
          },
        ],
        grants: [
          schemaGrant("shipping", "SELECT on all tables"),
          schemaGrant("catalog", "SELECT on all tables"),
          schemaGrant("audit", "SELECT on all tables"),
          ...Array.from({ length: extraDirectGrantCount }, (_, index) =>
            schemaGrant(`extra_${index}`, "USAGE")
          ),
        ],
      },
      "app_readwrite@logistics": {
        grants: [
          schemaGrant("shipping", "SELECT · INSERT · UPDATE · DELETE"),
          schemaGrant("catalog", "SELECT · INSERT · UPDATE · DELETE"),
        ],
      },
      "cloud_admin@functions": {
        grants: [schemaGrant("public", "ALL — superuser")],
      },
    },
    databases: ["logistics", "billing", "auth", "functions"],
    publicGrants: {
      functions: [schemaGrant("public", "USAGE · EXECUTE on functions")],
    },
    roles: ACCESS_MAP_ROLES,
    ...rest,
  };
}

const ROLE_DETAIL_ROLES = [
  role({ memberOf: ["app_writer"], roleName: "app_user" }),
  role({
    attributes: { canLogin: false },
    comment: "Application write group.",
    roleName: "app_writer",
  }),
  role({ memberOf: ["app_user"], roleName: "reporting_reader" }),
];

function tableGrant(objectName: string, privilege: string) {
  return {
    grantor: "postgres",
    objectName,
    objectType: GrantObjectType.TABLE,
    privilege,
    schemaName: "public",
  };
}

function roleDetailFixture({
  extraGrants = [],
  ...rest
}: Partial<RoleFixture> & { extraGrants?: GrantInit[] } = {}) {
  return {
    access: {
      "app_user@appdb": {
        defaultPrivileges: [
          {
            creatorRole: `${INSTANCE}/roles/app_owner`,
            creatorRoleName: "app_owner",
            objectType: DefaultPrivilegeObjectType.TABLES,
            privilege: "SELECT",
            schemaName: "analytics",
          },
        ],
        grants: [
          tableGrant("orders", "SELECT"),
          tableGrant("orders", "UPDATE"),
          {
            grantor: "postgres",
            objectName: "daily_revenue",
            objectType: GrantObjectType.VIEW,
            privilege: "SELECT",
            schemaName: "analytics",
            withGrantOption: true,
          },
          ...extraGrants,
        ],
        ownedObjects: [
          {
            objectName: "job_runs",
            objectType: GrantObjectType.TABLE,
            schemaName: "internal",
          },
        ],
      },
    },
    databases: ["appdb"],
    publicGrants: {
      appdb: [{ ...schemaGrant("public", "USAGE"), grantor: "postgres" }],
    },
    roles: ROLE_DETAIL_ROLES,
    ...rest,
  };
}

function leafId(resourceName: string) {
  return resourceName.split("/").at(-1) ?? "";
}

function roleFixtureDatabase(id: string) {
  return create(DatabaseSchema, {
    characterSet: "UTF8",
    collation: "en_US.UTF-8",
    displayName: id,
    name: `${INSTANCE}/databases/${id}`,
    owner: "app_owner",
  });
}

function roleFixtureServices(fixture: RoleFixture) {
  const accessFor = (parent: string, database: string) =>
    fixture.access[`${leafId(parent)}@${leafId(database)}`];

  const roleService: Partial<ServiceImpl<typeof RoleService>> = {
    listPublicGrants: ({ parent }) =>
      create(ListPublicGrantsResponseSchema, {
        grants: fixture.publicGrants[leafId(parent)] ?? [],
      }),
    listRoleDefaultPrivileges: ({ database, parent }) =>
      create(ListRoleDefaultPrivilegesResponseSchema, {
        defaultPrivileges: accessFor(parent, database)?.defaultPrivileges ?? [],
      }),
    listRoleGrants: ({ database, parent }) =>
      create(ListRoleGrantsResponseSchema, {
        grants: accessFor(parent, database)?.grants ?? [],
      }),
    listRoleOwnedObjects: ({ database, parent }) =>
      create(ListRoleOwnedObjectsResponseSchema, {
        ownedObjects: accessFor(parent, database)?.ownedObjects ?? [],
      }),
    listRoles: () =>
      create(ListRolesResponseSchema, {
        roles: fixture.roles.map((init) => create(RoleSchema, init)),
      }),
  };

  const databaseService: Partial<ServiceImpl<typeof DatabaseService>> = {
    getDatabase: ({ name }) =>
      create(GetDatabaseResponseSchema, {
        database: roleFixtureDatabase(leafId(name)),
      }),
    listDatabases: () =>
      create(ListDatabasesResponseSchema, {
        databases: fixture.databases.map(roleFixtureDatabase),
      }),
  };

  return { database: databaseService, role: roleService };
}

function filteredRoleGrantsFixture() {
  return roleDetailFixture({
    extraGrants: [
      {
        grantor: "postgres",
        objectName: "recent_orders",
        objectType: GrantObjectType.VIEW,
        privilege: "SELECT",
        schemaName: "public",
        withGrantOption: false,
      },
    ],
  });
}

export type { RoleFixture };

export {
  accessMapFixture,
  filteredRoleGrantsFixture,
  ROLES_TABLE_ROLES,
  roleFixtureServices,
};
