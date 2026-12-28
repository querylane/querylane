"use client";

import { Clock, Crown, Globe } from "lucide-react";
import type { GrantsView } from "@/components/console-pages/role/detail/role-detail-search";
import {
  DirectGrantsLede,
  DirectGrantsSection,
} from "@/components/console-pages/role/grants/direct-grants-section";
import { loadedFacetState } from "@/components/console-pages/role/grants/facet-preview";
import type { DefaultPrivilegeRule } from "@/components/console-pages/role/grants/model/default-privileges";
import { DEFAULT_PRIV_OBJECT_LABEL } from "@/components/console-pages/role/grants/model/default-privileges";
import type { FacetStates } from "@/components/console-pages/role/grants/model/facets";
import { EXAMPLE_LIMIT } from "@/components/console-pages/role/grants/model/group-options";
import { TABLE_LIKE_TYPES } from "@/components/console-pages/role/grants/model/object-meta";
import { ownedStats } from "@/components/console-pages/role/grants/model/owned-objects";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import type { SchemaGrantGroup } from "@/components/console-pages/role/grants/model/schema-index";
import {
  ReachRow,
  SectionHead,
} from "@/components/console-pages/role/grants/overview-rows";
import type { OwnedObject } from "@/protogen/querylane/console/v1alpha1/role_pb";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const ownsPreview = (objects: OwnedObject[]) => {
  if (objects.length === 0) {
    return "Nothing owned in this database.";
  }

  const breakdown = ownedStats(objects)
    .map((stat) => `${stat.count.toLocaleString()} ${stat.label}`)
    .join(" · ");

  const schemas = new Set<string>();

  for (const object of objects) {
    if (object.schemaName) {
      schemas.add(object.schemaName);
    }
  }

  const schemaList = [...schemas].toSorted((a, b) => a.localeCompare(b));

  if (schemaList.length === 0) {
    return breakdown;
  }

  const shown = schemaList.slice(0, EXAMPLE_LIMIT - 1).join(", ");
  const extra = schemaList.length - (EXAMPLE_LIMIT - 1);
  const schemaSummary = extra > 0 ? `${shown} +${extra}` : shown;

  return `${breakdown} in ${schemaSummary}`;
};

const defaultsPreview = (rules: DefaultPrivilegeRule[]) => {
  const [first] = rules;

  if (!first) {
    return "No future-grant rules.";
  }

  const label = DEFAULT_PRIV_OBJECT_LABEL[first.objectType];

  return `${rules.length} rule${rules.length === 1 ? "" : "s"} — when ${first.creatorRoleName} creates new ${label} in ${first.schemaName || "any schema"}…`;
};

const publicPreview = (objects: GrantedObject[]) => {
  if (objects.length === 0) {
    return "No PUBLIC grants visible.";
  }

  const tableObjects = objects.filter((object) =>
    TABLE_LIKE_TYPES.has(object.objectType)
  );

  const schemaObjects = objects.filter(
    (object) => object.objectType === GrantObjectType.SCHEMA
  );

  const parts: string[] = [];

  if (tableObjects.length > 0) {
    const count = tableObjects.length;

    parts.push(
      `${publicPrivilegeSummary(tableObjects)} on ${count} table${count === 1 ? "" : "s"}`
    );
  }

  if (schemaObjects.length > 0) {
    const count = schemaObjects.length;

    parts.push(
      `${publicPrivilegeSummary(schemaObjects)} on ${count} schema${count === 1 ? "" : "s"}`
    );
  }

  const detail = parts.length > 0 ? ` — ${parts.join(", ")}` : "";

  return `${objects.length} grant${objects.length === 1 ? "" : "s"}${detail}`;
};

const publicPrivilegeSummary = (objects: GrantedObject[]) => {
  const names: string[] = [];
  const seen = new Set<string>();

  for (const object of objects) {
    for (const privilege of object.privileges) {
      if (seen.has(privilege.name)) {
        continue;
      }

      seen.add(privilege.name);

      names.push(privilege.name);
    }
  }

  if (names.length === 0) {
    return "Privileges";
  }

  if (names.length <= 2) {
    return names.join(", ");
  }

  return `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
};

const OverviewLede = ({
  grantsPartial,
  indirectPaths,
  schemaCount,
  totalDirect,
}: {
  grantsPartial: boolean;
  indirectPaths: number;
  schemaCount: number;
  totalDirect: number;
}) => (
  <p className="text-sm leading-relaxed text-muted-foreground">
    <DirectGrantsLede
      grantsPartial={grantsPartial}
      schemaCount={schemaCount}
      totalDirect={totalDirect}
    />
    {indirectPaths > 0 ? (
      <>
        {" "}
        Reachable via{" "}
        <strong className="font-medium text-foreground">{indirectPaths}</strong>{" "}
        indirect path{indirectPaths === 1 ? "" : "s"}.
      </>
    ) : null}
  </p>
);

const GrantsOverview = ({
  databaseName,
  defaultPrivilegesPartial,
  defaultRules,
  facetStates,
  grantsPartial,
  objects,
  onNavigate,
  ownedPartial,
  ownedObjects,
  publicGrantsPartial,
  publicObjects,
  schemaIndex,
}: {
  databaseName: string | undefined;
  defaultPrivilegesPartial: boolean;
  defaultRules: DefaultPrivilegeRule[];
  facetStates: FacetStates;
  grantsPartial: boolean;
  objects: GrantedObject[];
  onNavigate: (next: GrantsView) => void;
  ownedPartial: boolean;
  ownedObjects: OwnedObject[];
  publicGrantsPartial: boolean;
  publicObjects: GrantedObject[];
  schemaIndex: SchemaGrantGroup[];
}) => {
  const totalDirect = objects.length;

  const indirectPaths =
    (ownedObjects.length > 0 ? 1 : 0) +
    (defaultRules.length > 0 ? 1 : 0) +
    (publicObjects.length > 0 ? 1 : 0);

  const handleOpenOwnedObjects = () => {
    onNavigate({ kind: "reach", reach: "owns" });
  };

  const handleOpenDefaultGrants = () => {
    onNavigate({ kind: "reach", reach: "defaults" });
  };

  const handleOpenPublicGrants = () => {
    onNavigate({ kind: "reach", reach: "public" });
  };

  return (
    <div className="flex flex-col gap-8">
      <DirectGrantsSection
        databaseName={databaseName}
        grantsPartial={grantsPartial}
        indirectPaths={indirectPaths}
        onNavigate={onNavigate}
        schemaIndex={schemaIndex}
        totalDirect={totalDirect}
      />

      <section className="flex flex-col gap-3">
        <SectionHead
          hint="implicit & inherited paths"
          title="Also reachable via"
        />
        <div className="overflow-hidden rounded-md border border-border">
          <ReachRow
            count={ownedObjects.length}
            desc={
              ownedPartial
                ? "Available ownership results are incomplete."
                : ownsPreview(ownedObjects)
            }
            icon={Crown}
            iconClassName="text-warning-600 dark:text-warning-400"
            name="Owns"
            onClick={handleOpenOwnedObjects}
            partial={ownedPartial}
            state={loadedFacetState(facetStates.owned)}
            unit="object"
          />
          <ReachRow
            count={defaultRules.length}
            desc={
              defaultPrivilegesPartial
                ? "Available default privilege results are incomplete."
                : defaultsPreview(defaultRules)
            }
            icon={Clock}
            iconClassName="text-permission-600 dark:text-permission-300"
            name="Default privileges"
            onClick={handleOpenDefaultGrants}
            partial={defaultPrivilegesPartial}
            state={loadedFacetState(facetStates.defaults)}
            unit="rule"
          />
          <ReachRow
            count={publicObjects.length}
            desc={
              publicGrantsPartial
                ? "Available PUBLIC grant results are incomplete."
                : publicPreview(publicObjects)
            }
            icon={Globe}
            iconClassName="text-reference-600 dark:text-reference-400"
            name="Granted to PUBLIC"
            onClick={handleOpenPublicGrants}
            partial={publicGrantsPartial}
            state={loadedFacetState(facetStates.publicGrants)}
            unit="grant"
          />
        </div>
      </section>
    </div>
  );
};

export { GrantsOverview, OverviewLede };
