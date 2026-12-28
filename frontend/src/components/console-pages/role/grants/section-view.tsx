"use client";

import { Database } from "lucide-react";
import type { GrantsView } from "@/components/console-pages/role/detail/role-detail-search";
import { DefaultsDrillView } from "@/components/console-pages/role/grants/default-grants-view";
import { GrantsEmptyState } from "@/components/console-pages/role/grants/drilldown-chrome";
import {
  CharacterBanner,
  GrantsHeaderLeft,
  GrantsTopBar,
} from "@/components/console-pages/role/grants/grants-header";
import type { DefaultPrivilegeRule } from "@/components/console-pages/role/grants/model/default-privileges";
import { groupDefaultPrivileges } from "@/components/console-pages/role/grants/model/default-privileges";
import type { FacetStates } from "@/components/console-pages/role/grants/model/facets";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { aggregateGrants } from "@/components/console-pages/role/grants/model/role-grants-shared";
import type {
  RoleGrantsTableSlice,
  SetRoleGrantsTableFilter,
} from "@/components/console-pages/role/grants/model/role-grants-table-filter";
import type { SchemaGrantGroup } from "@/components/console-pages/role/grants/model/schema-index";
import { buildSchemaIndex } from "@/components/console-pages/role/grants/model/schema-index";
import { PublicDrillView } from "@/components/console-pages/role/grants/public-grants-view";
import { GrantsOverview } from "@/components/console-pages/role/grants/role-grants-overview";
import { OwnsGrantsView } from "@/components/console-pages/role/grants/role-grants-owns-view";
import { SchemaGrantsView } from "@/components/console-pages/role/grants/role-grants-schema-view";
import { EmptyState } from "@/components/section-feedback/empty-state";
import type { RoleKind } from "@/lib/roles/kinds";
import type { PredefinedRoleInfo } from "@/lib/roles/predefined";
import type {
  ObjectGrant,
  OwnedObject,
  RoleDefaultPrivilege,
} from "@/protogen/querylane/console/v1alpha1/role_pb";

const grantsLoadState = ({
  databaseName,
  databases,
  error,
  isPending,
}: {
  databaseName: string | undefined;
  databases: {
    id: string;
    name: string;
  }[];
  error: unknown;
  isPending: boolean;
}) => {
  if (isPending) {
    return <p className="text-sm text-muted-foreground">Loading grants…</p>;
  }

  if (databases.length === 0) {
    return (
      <EmptyState
        description="This instance has no databases to inspect for object privileges."
        icon={Database}
        title="No databases"
      />
    );
  }

  const hasError = Boolean(error);

  if (hasError) {
    return (
      <p className="text-sm text-destructive">
        Could not load grants for{" "}
        <span className="font-mono">{databaseName}</span>.
      </p>
    );
  }

  return null;
};

const GrantsViewBody = ({
  databaseName,
  defaultPrivilegesPartial,
  defaultRules,
  facetStates,
  grantsPartial,
  kind,
  objects,
  onNavigateGrants,
  onTableFilterChange,
  ownedObjects,
  ownedPartial,
  publicObjects,
  publicGrantsPartial,
  roleName,
  schemaGroup,
  schemaIndex,
  tableSlice,
  view,
}: {
  databaseName: string | undefined;
  defaultPrivilegesPartial: boolean;
  defaultRules: DefaultPrivilegeRule[];
  facetStates: FacetStates;
  grantsPartial: boolean;
  kind: RoleKind;
  objects: GrantedObject[];
  onNavigateGrants: (next: GrantsView) => void;
  onTableFilterChange?: SetRoleGrantsTableFilter | undefined;
  ownedObjects: OwnedObject[];
  ownedPartial: boolean;
  publicObjects: GrantedObject[];
  publicGrantsPartial: boolean;
  roleName: string;
  schemaGroup: SchemaGrantGroup | null;
  schemaIndex: SchemaGrantGroup[];
  tableSlice?: RoleGrantsTableSlice | undefined;
  view: GrantsView;
}) => {
  if (view.kind === "schema" && schemaGroup) {
    return (
      <SchemaGrantsView
        databaseName={databaseName}
        group={schemaGroup}
        onNavigate={onNavigateGrants}
        onTableFilterChange={onTableFilterChange}
        partial={grantsPartial}
        tableSlice={tableSlice}
        type={view.type}
      />
    );
  }

  if (view.kind === "schema") {
    return (
      <GrantsEmptyState title="Grant results are incomplete">
        {`${view.schema} is not shown in the available direct grant results.`}
      </GrantsEmptyState>
    );
  }

  if (view.kind === "reach" && view.reach === "owns") {
    return (
      <OwnsGrantsView
        databaseName={databaseName}
        directGrants={objects}
        kind={kind}
        onTableFilterChange={onTableFilterChange}
        ownedObjects={ownedObjects}
        partial={ownedPartial}
        roleName={roleName}
        tableSlice={tableSlice}
      />
    );
  }

  if (view.kind === "reach" && view.reach === "defaults") {
    return (
      <DefaultsDrillView
        partial={defaultPrivilegesPartial}
        rules={defaultRules}
      />
    );
  }

  if (view.kind === "reach" && view.reach === "public") {
    return (
      <PublicDrillView
        objects={publicObjects}
        onTableFilterChange={onTableFilterChange}
        partial={publicGrantsPartial}
        tableSlice={tableSlice}
      />
    );
  }

  return (
    <GrantsOverview
      databaseName={databaseName}
      defaultPrivilegesPartial={defaultPrivilegesPartial}
      defaultRules={defaultRules}
      facetStates={facetStates}
      grantsPartial={grantsPartial}
      objects={objects}
      onNavigate={onNavigateGrants}
      ownedObjects={ownedObjects}
      ownedPartial={ownedPartial}
      publicGrantsPartial={publicGrantsPartial}
      publicObjects={publicObjects}
      schemaIndex={schemaIndex}
    />
  );
};

const GrantsSectionView = ({
  builtinInfo,
  databaseName,
  databases,
  defaultPrivilegesPartial,
  defaultPrivileges,
  error,
  facetStates,
  grantsPartial,
  grantsView,
  isPending,
  kind,
  objects,
  onNavigateGrants,
  onSelectDatabase,
  onTableFilterChange,
  ownedObjects,
  ownedPartial,
  publicGrants,
  publicGrantsPartial,
  roleName,
  selectedDatabaseId,
  tableSlice,
}: {
  builtinInfo: PredefinedRoleInfo | null;
  databaseName: string | undefined;
  databases: {
    id: string;
    name: string;
  }[];
  defaultPrivilegesPartial: boolean;
  defaultPrivileges: RoleDefaultPrivilege[];
  error: unknown;
  facetStates: FacetStates;
  grantsPartial: boolean;
  grantsView: GrantsView;
  isPending: boolean;
  kind: RoleKind;
  objects: GrantedObject[];
  onNavigateGrants: (next: GrantsView) => void;
  onSelectDatabase: (value: string) => void;
  onTableFilterChange?: SetRoleGrantsTableFilter | undefined;
  ownedObjects: OwnedObject[];
  ownedPartial: boolean;
  publicGrants: ObjectGrant[];
  publicGrantsPartial: boolean;
  roleName: string;
  selectedDatabaseId: string | undefined;
  tableSlice?: RoleGrantsTableSlice | undefined;
}) => {
  const loadState = grantsLoadState({
    databaseName,
    databases,
    error,
    isPending,
  });

  const publicObjects = aggregateGrants(publicGrants);
  const defaultRules = groupDefaultPrivileges(defaultPrivileges);
  const schemaIndex = buildSchemaIndex(objects);

  const requestedSchema =
    grantsView.kind === "schema" ? grantsView.schema : null;

  const schemaGroup =
    requestedSchema === null
      ? null
      : (schemaIndex.find(
          (group) =>
            group.schema === requestedSchema ||
            (group.database && databaseName === requestedSchema)
        ) ?? null);

  const view: GrantsView =
    requestedSchema !== null && schemaGroup === null && !grantsPartial
      ? { kind: "overview" }
      : grantsView;

  const isOverview = view.kind === "overview";
  const showOverviewChrome = isOverview && !loadState;

  const handleBackToOverview = () => {
    onNavigateGrants({ kind: "overview" });
  };

  return (
    <div className="flex flex-col gap-6">
      <GrantsTopBar
        databases={databases}
        grantsPartial={grantsPartial}
        kind={kind}
        left={
          <GrantsHeaderLeft
            defaultRules={defaultRules}
            grantsPartial={grantsPartial}
            isOverview={isOverview}
            loading={Boolean(loadState)}
            onBack={handleBackToOverview}
            ownedObjects={ownedObjects}
            publicObjects={publicObjects}
            schemaIndex={schemaIndex}
            totalDirect={objects.length}
          />
        }
        objects={objects}
        onSelectDatabase={onSelectDatabase}
        selectedDatabaseId={selectedDatabaseId}
        showBadge={showOverviewChrome}
      />
      {showOverviewChrome ? (
        <CharacterBanner
          builtinInfo={builtinInfo}
          kind={kind}
          roleName={roleName}
        />
      ) : null}
      {showOverviewChrome && kind === "group" ? (
        <p className="text-sm text-muted-foreground">
          This role can&apos;t log in; its members inherit these grants.
        </p>
      ) : null}
      {loadState ?? (
        <GrantsViewBody
          databaseName={databaseName}
          defaultPrivilegesPartial={defaultPrivilegesPartial}
          defaultRules={defaultRules}
          facetStates={facetStates}
          grantsPartial={grantsPartial}
          kind={kind}
          objects={objects}
          onNavigateGrants={onNavigateGrants}
          onTableFilterChange={onTableFilterChange}
          ownedObjects={ownedObjects}
          ownedPartial={ownedPartial}
          publicGrantsPartial={publicGrantsPartial}
          publicObjects={publicObjects}
          roleName={roleName}
          schemaGroup={schemaGroup}
          schemaIndex={schemaIndex}
          tableSlice={tableSlice}
          view={view}
        />
      )}
    </div>
  );
};

export { GrantsSectionView };
