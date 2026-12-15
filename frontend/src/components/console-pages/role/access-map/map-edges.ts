import type {
  RolesAccessMapEdge,
  RolesAccessMapEdgeTone,
} from "@/components/console-pages/role/access-map/edge-records";
import { mergeEdge } from "@/components/console-pages/role/access-map/edge-records";
import type { RolesAccessMapObjectNode } from "@/components/console-pages/role/access-map/object-nodes";
import { addObjectNode } from "@/components/console-pages/role/access-map/object-nodes";
import type { RoleAccessMapResource } from "@/hooks/api/role/access-map";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  ObjectGrant,
  RoleDefaultPrivilege,
} from "@/protogen/querylane/console/v1alpha1/role_pb";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const roleNodeIdForAccess = (access: RoleAccessMapResource) =>
  `role:${access.roleId || access.roleName}`;

const addOwnedObjectEdges = ({
  access,
  edgesById,
  objectsById,
  roleNodeId,
}: {
  access: RoleAccessMapResource;
  edgesById: Map<string, RolesAccessMapEdge>;
  objectsById: Map<string, RolesAccessMapObjectNode>;
  roleNodeId: string;
}) => {
  for (const object of access.ownedObjects) {
    const target = addObjectNode(objectsById, {
      databaseId: access.databaseId,
      databaseName: access.databaseName,
      objectName: object.objectName,
      objectType: object.objectType,
      schemaName: object.schemaName,
    });

    if (isNonEmptyString(target)) {
      mergeEdge({
        edgesById,
        privilege: "OWNER",
        source: roleNodeId,
        target,
        tone: "owner",
      });
    }
  }
};

const addGrantEdges = ({
  databaseId,
  databaseName,
  edgesById,
  grants,
  objectsById,
  source,
  tone,
}: {
  databaseId: string;
  databaseName: string;
  edgesById: Map<string, RolesAccessMapEdge>;
  grants: ObjectGrant[];
  objectsById: Map<string, RolesAccessMapObjectNode>;
  source: string;
  tone: RolesAccessMapEdgeTone;
}) => {
  for (const grant of grants) {
    const target = addObjectNode(objectsById, {
      databaseId,
      databaseName,
      objectName: grant.objectName,
      objectType: grant.objectType,
      schemaName: grant.schemaName,
    });

    if (isNonEmptyString(target)) {
      mergeEdge({
        edgesById,
        privilege: grant.privilege,
        source,
        target,
        tone,
      });
    }
  }
};

const defaultPrivilegeLabel = ({
  defaultPrivilege,
  roleName,
}: {
  defaultPrivilege: RoleDefaultPrivilege;
  roleName: string;
}) => `default privileges: ${defaultPrivilege.privilege} → ${roleName}`;

const defaultPrivilegeObjectTarget = (input: {
  databaseId: string;
  databaseName: string;
  defaultPrivilege: RoleDefaultPrivilege;
  objectsById: Map<string, RolesAccessMapObjectNode>;
}) => {
  if (input.defaultPrivilege.schemaName) {
    return addObjectNode(input.objectsById, {
      databaseId: input.databaseId,
      databaseName: input.databaseName,
      objectName: "",
      objectType: GrantObjectType.SCHEMA,
      schemaName: input.defaultPrivilege.schemaName,
    });
  }

  return addObjectNode(input.objectsById, {
    databaseId: input.databaseId,
    databaseName: input.databaseName,
    objectName: input.databaseName,
    objectType: GrantObjectType.DATABASE,
    schemaName: "",
  });
};

const addDefaultPrivilegeEdges = ({
  access,
  edgesById,
  objectsById,
  roleNodeIds,
}: {
  access: RoleAccessMapResource;
  edgesById: Map<string, RolesAccessMapEdge>;
  objectsById: Map<string, RolesAccessMapObjectNode>;
  roleNodeIds: Set<string>;
}) => {
  const { defaultPrivileges } = access;

  for (const defaultPrivilege of defaultPrivileges) {
    const creatorRoleId =
      parseResourceLeafId(defaultPrivilege.creatorRole) ||
      defaultPrivilege.creatorRoleName;

    const source = `role:${creatorRoleId}`;

    if (!roleNodeIds.has(source)) {
      continue;
    }

    const target = defaultPrivilegeObjectTarget({
      databaseId: access.databaseId,
      databaseName: access.databaseName,
      defaultPrivilege,
      objectsById,
    });

    if (isNonEmptyString(target)) {
      mergeEdge({
        edgesById,
        privilege: defaultPrivilegeLabel({
          defaultPrivilege,
          roleName: access.roleName,
        }),
        source,
        target,
        tone: "default",
      });
    }
  }
};

export {
  addDefaultPrivilegeEdges,
  addGrantEdges,
  addOwnedObjectEdges,
  roleNodeIdForAccess,
};
