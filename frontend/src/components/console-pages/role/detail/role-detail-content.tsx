"use client";

import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { buildAccessRows } from "@/components/console-pages/role/detail/access-rows";
import {
  connLimitDisplay,
  directGrantsSubText,
  ownedSubText,
  rlsNoteText,
} from "@/components/console-pages/role/detail/detail-copy";
import { shouldLoadRoleFacets } from "@/components/console-pages/role/detail/detail-state";
import type { RelatedRole } from "@/components/console-pages/role/detail/related-roles";
import {
  builtinDetailText,
  deriveBuiltinParents,
} from "@/components/console-pages/role/detail/related-roles";
import type { Section } from "@/components/console-pages/role/detail/role-detail-model";
import type {
  GrantsReach,
  GrantsType,
  GrantsView,
  RoleDetailSearch,
  RoleTab,
} from "@/components/console-pages/role/detail/role-detail-search";
import { RoleDetailView } from "@/components/console-pages/role/detail/role-detail-view";
import { TABLE_LIKE_TYPES } from "@/components/console-pages/role/grants/model/object-meta";
import {
  useRoleFacets,
  useRoleGrants,
} from "@/components/console-pages/role/grants/use-grants-data";
import { useDb } from "@/lib/database/context-state";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { deriveRoleKind } from "@/lib/roles/kinds";
import type { MemberEntry } from "@/lib/roles/members";
import { membershipOptionBadges } from "@/lib/roles/members";
import { passwordExpiryStatus } from "@/lib/roles/password-expiry";
import {
  isPredefinedRoleName,
  predefinedRoleInfo,
} from "@/lib/roles/predefined";
import { buildRoleSql } from "@/lib/roles/sql";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

const roleSectionSearch = (previous: RoleDetailSearch, next: Section) => {
  const stayOnGrants = next === "grants";

  return {
    ...previous,
    grantsReach: stayOnGrants ? previous.grantsReach : undefined,
    grantsSchema: stayOnGrants ? previous.grantsSchema : undefined,
    grantsType: stayOnGrants ? previous.grantsType : undefined,
    tab: next === "overview" ? undefined : next,
  } satisfies RoleDetailSearch;
};

const hasReadWriteBuiltin = (role: Role) =>
  [
    role.roleName,
    ...role.memberOf.map((membership) => membership.roleName),
  ].some((name) => name === "pg_read_all_data" || name === "pg_write_all_data");

const connectionLimitSubText = ({ attributes }: Role) =>
  attributes?.canLogin === true
    ? connLimitDisplay(attributes.connectionLimit)
    : undefined;

const resolveGrantsView = ({
  section,
  grantsReach,
  grantsSchema,
  grantsType,
}: {
  section: Section;
  grantsReach: GrantsReach | undefined;
  grantsSchema: string | undefined;
  grantsType: GrantsType | undefined;
}) => {
  if (section !== "grants") {
    return { kind: "overview" } satisfies GrantsView;
  }

  if (grantsReach) {
    return { kind: "reach", reach: grantsReach } satisfies GrantsView;
  }

  if (isNonEmptyString(grantsSchema)) {
    return {
      kind: "schema",
      schema: grantsSchema,
      type: grantsType,
    } satisfies GrantsView;
  }

  return { kind: "overview" } satisfies GrantsView;
};

const useGrantsNavigation = (setChosenDbId: (next: string) => void) => {
  const navigate = useNavigate({
    from: "/instances/$instanceId/roles/$roleId",
  });

  const setSection = (next: Section) => {
    handleNavigationResult(
      navigate({
        replace: true,
        search: (previous) => roleSectionSearch(previous, next),
      }),
      { area: "role-detail.section" }
    );
  };

  const onNavigateGrants = (next: GrantsView) => {
    handleNavigationResult(
      navigate({
        replace: false,
        search: (previous) => ({
          ...previous,
          grantsReach: next.kind === "reach" ? next.reach : undefined,
          grantsSchema: next.kind === "schema" ? next.schema : undefined,
          grantsType: next.kind === "schema" ? next.type : undefined,
          tab: "grants",
        }),
      }),
      { area: "role-detail.grants" }
    );
  };

  const onSelectGrantsDatabase = (next: string) => {
    setChosenDbId(next);

    handleNavigationResult(
      navigate({
        replace: true,
        search: (previous) => ({
          ...previous,
          grantsReach: undefined,
          grantsSchema: undefined,
          grantsType: undefined,
        }),
      }),
      { area: "role-detail.grants-database" }
    );
  };

  return { onNavigateGrants, onSelectGrantsDatabase, setSection };
};

const RoleDetailContent = ({
  grantsReach,
  grantsSchema,
  grantsType,
  instanceId,
  members,
  role,
  roleId,
  tab,
}: {
  grantsReach: GrantsReach | undefined;
  grantsSchema: string | undefined;
  grantsType: GrantsType | undefined;
  instanceId: string;
  members: MemberEntry[];
  role: Role;
  roleId: string;
  tab: RoleTab | undefined;
}) => {
  const section: Section = tab ?? "overview";
  const { databases, selectedDatabase } = useDb();
  const [chosenDbId, setChosenDbId] = useState<string | null>(null);

  const { onNavigateGrants, onSelectGrantsDatabase, setSection } =
    useGrantsNavigation(setChosenDbId);

  const grantsView = resolveGrantsView({
    section,
    grantsReach,
    grantsSchema,
    grantsType,
  });

  const { attributes } = role;
  const kind = deriveRoleKind(role);
  const isSystem = role.isSystemRole || isPredefinedRoleName(role.roleName);
  const builtinInfo = predefinedRoleInfo(role.roleName);
  const expiry = passwordExpiryStatus(attributes?.validUntil);
  const comment = isSystem ? undefined : role.comment || undefined;

  const effectiveDbId =
    chosenDbId ?? selectedDatabase?.id ?? databases[0]?.id ?? null;

  const effectiveDb =
    databases.find((database) => database.id === effectiveDbId) ?? null;

  const {
    grantObjects,
    grantSchemaCount,
    grantsDeferred,
    grantsError,
    grantsPartial,
    grantsPending,
    grantsReady,
  } = useRoleGrants({
    effectiveDbId,
    instanceId,
    loadGrants: isSystem || shouldLoadRoleFacets(section),
    roleId,
  });

  const directGrantsSub = directGrantsSubText({
    deferred: grantsDeferred,
    effectiveDbId,
    error: grantsError,
    grantSchemaCount,
    grantsReady,
  });

  const {
    defaultPrivileges,
    defaultPrivilegesPartial,
    facetStates,
    ownedError,
    ownedObjects,
    ownedPartial,
    ownedReady,
    publicGrants,
    publicGrantsPartial,
  } = useRoleFacets({
    effectiveDbId,
    instanceId,
    isSystem,
    loadFacets: shouldLoadRoleFacets(section),
    roleId,
  });

  const ownedSub = ownedSubText({
    databaseName: effectiveDb?.name,
    deferred: facetStates.owned === "idle",
    effectiveDbId,
    error: ownedError,
    ownedCount: ownedObjects.length,
    ownedReady,
  });

  const partialAccess = [
    grantsPartial,
    ownedPartial,
    publicGrantsPartial,
    defaultPrivilegesPartial,
  ].some(Boolean);

  const belongsTo: RelatedRole[] = role.memberOf.map((membership) => ({
    grantor: membership.grantor || undefined,
    options: membershipOptionBadges(membership),
    roleId: parseResourceLeafId(membership.role),
    roleName: membership.roleName,
  }));

  const memberRows: RelatedRole[] = members.map((member) => ({
    options: membershipOptionBadges(member),
    roleId: member.roleId,
    roleName: member.roleName,
  }));

  const sql = buildRoleSql(role);

  const connLimitSub = connectionLimitSubText(role);

  const { details: builtinParentDetails, names: builtinParents } =
    deriveBuiltinParents(role);

  const isSuperuser = Boolean(attributes?.isSuperuser);
  const bypassesRls = Boolean(attributes?.bypassesRls);
  const readWriteBuiltin = hasReadWriteBuiltin(role);

  const hasTableGrants = grantObjects.some((object) =>
    TABLE_LIKE_TYPES.has(object.objectType)
  );

  const tableAccessActive =
    hasTableGrants || ownedObjects.length > 0 || readWriteBuiltin;

  const rlsNote = rlsNoteText({ bypassesRls, isSuperuser, tableAccessActive });

  const builtinDetail = builtinDetailText(builtinInfo, builtinParents);
  const builtinActive = builtinInfo !== null || builtinParents.length > 0;

  const accessRows = buildAccessRows({
    belongsTo,
    builtinActive,
    builtinDetail,
    builtinInfo,
    builtinParents,
    effectiveDb,
    grantObjects,
    grantsDeferred,
    grantsReady,
    isSuperuser,
    ownedCount: ownedObjects.length,
    ownedState: facetStates.owned,
    publicCount: publicGrants.length,
    publicGrantsState: facetStates.publicGrants,
  });

  return (
    <RoleDetailView
      accessRows={accessRows}
      attributes={attributes}
      belongsTo={belongsTo}
      builtinInfo={builtinInfo}
      builtinParentDetails={builtinParentDetails}
      comment={comment ?? ""}
      connLimitSub={connLimitSub}
      databases={databases}
      defaultPrivileges={defaultPrivileges}
      defaultPrivilegesPartial={defaultPrivilegesPartial}
      directGrantsSub={directGrantsSub}
      effectiveDb={effectiveDb}
      effectiveDbId={effectiveDbId}
      expiry={expiry}
      facetStates={facetStates}
      grantObjects={grantObjects}
      grantsError={grantsError}
      grantsPartial={grantsPartial}
      grantsPending={grantsPending}
      grantsReady={grantsReady}
      grantsView={grantsView}
      instanceId={instanceId}
      isSystem={isSystem}
      kind={kind}
      memberRows={memberRows}
      onNavigateGrants={onNavigateGrants}
      onSelectGrantsDatabase={onSelectGrantsDatabase}
      ownedObjects={ownedObjects}
      ownedPartial={ownedPartial}
      ownedReady={ownedReady}
      ownedSub={ownedSub}
      partialAccess={partialAccess}
      publicGrants={publicGrants}
      publicGrantsPartial={publicGrantsPartial}
      rlsNote={rlsNote}
      role={role}
      section={section}
      setChosenDbId={setChosenDbId}
      setSection={setSection}
      sql={sql}
    />
  );
};

export { RoleDetailContent };
