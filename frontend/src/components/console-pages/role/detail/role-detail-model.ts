"use client";

import type { AccessSourceRow } from "@/components/console-pages/role/detail/access-rows";
import type {
  BuiltinParent,
  RelatedRole,
} from "@/components/console-pages/role/detail/related-roles";
import type {
  GrantsView,
  RoleTab,
} from "@/components/console-pages/role/detail/role-detail-search";
import type { FacetStates } from "@/components/console-pages/role/grants/model/facets";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import type { deriveRoleKind } from "@/lib/roles/kinds";
import type { passwordExpiryStatus } from "@/lib/roles/password-expiry";
import type { PredefinedRoleInfo } from "@/lib/roles/predefined";
import type {
  ObjectGrant,
  OwnedObject,
  Role,
  RoleAttributes,
  RoleDefaultPrivilege,
} from "@/protogen/querylane/console/v1alpha1/role_pb";

type Section = RoleTab;

interface RoleDetailViewProps {
  accessRows: AccessSourceRow[];
  attributes: RoleAttributes | undefined;
  belongsTo: RelatedRole[];
  builtinInfo: PredefinedRoleInfo | null;
  builtinParentDetails: BuiltinParent[];
  comment: string;
  connLimitSub: string | undefined;
  databases: {
    id: string;
    name: string;
  }[];
  defaultPrivileges: RoleDefaultPrivilege[];
  defaultPrivilegesPartial: boolean;
  directGrantsSub: string | undefined;
  effectiveDb: { id: string; name: string } | null;
  effectiveDbId: string | null;
  expiry: ReturnType<typeof passwordExpiryStatus>;
  facetStates: FacetStates;
  grantObjects: GrantedObject[];
  grantsError: unknown;
  grantsPartial: boolean;
  grantsPending: boolean;
  grantsReady: boolean;
  grantsView: GrantsView;
  instanceId: string;
  isSystem: boolean;
  kind: ReturnType<typeof deriveRoleKind>;
  memberRows: RelatedRole[];
  onNavigateGrants: (next: GrantsView) => void;
  onSelectGrantsDatabase: (next: string) => void;
  ownedObjects: OwnedObject[];
  ownedPartial: boolean;
  ownedReady: boolean;
  ownedSub: string | undefined;
  partialAccess: boolean;
  publicGrants: ObjectGrant[];
  publicGrantsPartial: boolean;
  rlsNote: string | null;
  role: Role;
  section: Section;
  setChosenDbId: (next: string) => void;
  setSection: (next: Section) => void;
  sql: string;
}

const isSection = (value: string): value is Section => {
  switch (value) {
    case "definition":
    case "grants":
    case "members":
    case "overview":
    case "access-map": {
      return true;
    }
    default: {
      return false;
    }
  }
};

export type { RoleDetailViewProps, Section };

export { isSection };
