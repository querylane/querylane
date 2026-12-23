"use client";

import { cn } from "cn";
import {
  Copy,
  Database,
  ShieldCheck,
  ShieldExclamationPoint,
} from "lucide-react";
import type { ReactNode } from "react";
import { BackBar } from "@/components/console-pages/role/grants/drilldown-chrome";
import type { DefaultPrivilegeRule } from "@/components/console-pages/role/grants/model/default-privileges";
import { TABLE_LIKE_TYPES } from "@/components/console-pages/role/grants/model/object-meta";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import type { SchemaGrantGroup } from "@/components/console-pages/role/grants/model/schema-index";
import { OverviewLede } from "@/components/console-pages/role/grants/role-grants-overview";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { SelectItem } from "@/components/ui/forms/select/options";
import { SelectContent } from "@/components/ui/forms/select/popup";
import {
  Select,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/forms/select/select";
import type { RoleKind } from "@/lib/roles/kinds";
import type { PredefinedRoleInfo } from "@/lib/roles/predefined";
import type { OwnedObject } from "@/protogen/querylane/console/v1alpha1/role_pb";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

type HeadlineTone = "danger" | "info" | "rw" | "ro" | "usage";

const HEADLINE_TONE_CLASS: Record<HeadlineTone, string> = {
  danger:
    "border-negative-500/30 bg-negative-500/10 text-red-700 dark:text-negative-400",
  info: "border-reference-500/30 bg-reference-500/10 text-reference-700 dark:text-reference-400",
  ro: "border-positive-500/30 bg-positive-500/10 text-positive-700 dark:text-positive-400",
  rw: "border-warning-500/30 bg-warning-500/10 text-warning-700 dark:text-warning-400",
  usage: "border-border bg-muted text-muted-foreground",
};

const DIRECT_GRANT_TITLE =
  "Summarizes this role's direct grants only. Ownership, PUBLIC, role membership, and built-in roles can add access that isn't reflected here.";

const grantsHeadline = (objects: GrantedObject[], kind: RoleKind) => {
  if (kind === "super" || kind === "repl") {
    return null;
  }

  const tableObjects = objects.filter((object) =>
    TABLE_LIKE_TYPES.has(object.objectType)
  );

  const writes = tableObjects.some((object) =>
    object.privileges.some((privilege) => privilege.name !== "SELECT")
  );

  if (tableObjects.length > 0) {
    return writes
      ? {
          label: "Direct: read + write",
          title: DIRECT_GRANT_TITLE,
          tone: "rw" as const,
        }
      : {
          label: "Direct: read only",
          title: DIRECT_GRANT_TITLE,
          tone: "ro" as const,
        };
  }

  const hasScope = objects.some(
    (object) =>
      object.objectType === GrantObjectType.SCHEMA ||
      object.objectType === GrantObjectType.DATABASE
  );

  if (hasScope) {
    return {
      label: "Direct: schema/database grants",
      title: DIRECT_GRANT_TITLE,
      tone: "usage",
    } satisfies { label: string; title: string; tone: HeadlineTone } | null;
  }

  return null;
};

const HeadlineBadge = ({
  kind,
  objects,
}: {
  kind: RoleKind;
  objects: GrantedObject[];
}) => {
  const headline = grantsHeadline(objects, kind);

  if (!headline) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-md border px-2 text-xs font-medium whitespace-nowrap",
        HEADLINE_TONE_CLASS[headline.tone]
      )}
      title={headline.title}
    >
      {headline.label}
    </span>
  );
};

const DatabaseSelect = ({
  databases,
  onChange,
  value,
}: {
  databases: {
    id: string;
    name: string;
  }[];
  onChange: (value: string) => void;
  value: string | undefined;
}) => {
  const handleDatabaseChange = (next: string | null | undefined) => {
    if (next !== null && next !== undefined) {
      onChange(next);
    }
  };

  return (
    <Select
      items={databases.map((database) => ({
        label: database.name,
        value: database.id,
      }))}
      onValueChange={handleDatabaseChange}
      value={value}
    >
      <SelectTrigger
        aria-label="Grants database"
        className="max-w-full"
        size="sm"
      >
        <Database className="size-3.5 text-muted-foreground" />
        <SelectValue placeholder="Select database" />
      </SelectTrigger>
      <SelectContent>
        {databases.map((database) => (
          <SelectItem key={database.id} value={database.id}>
            {database.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

const CharacterBanner = ({
  builtinInfo,
  kind,
  roleName,
}: {
  builtinInfo: PredefinedRoleInfo | null;
  kind: RoleKind;
  roleName: string;
}) => {
  if (kind === "builtin") {
    return (
      <Alert>
        <ShieldCheck aria-hidden="true" />
        <AlertTitle>
          Built-in role: grants implicit privileges to its members
        </AlertTitle>
        <AlertDescription>
          <span className="font-mono">{roleName}</span> ships with Postgres;
          there are no GRANT rows. Members automatically receive:
          {builtinInfo ? (
            <ul className="mt-1.5 list-disc pl-4">
              {builtinInfo.implicit.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <span>
              {" "}
              its hard-coded privileges (the exact set depends on the PostgreSQL
              version).
            </span>
          )}
        </AlertDescription>
      </Alert>
    );
  }

  if (kind === "super") {
    return (
      <Alert>
        <ShieldExclamationPoint aria-hidden="true" />
        <AlertTitle>Superuser: object grants don&apos;t gate access</AlertTitle>
        <AlertDescription>
          <span className="font-mono">{roleName}</span> bypasses every
          permission check, so these grants don&apos;t determine what it can do.
          The grants below are shown for audit. Revoke SUPERUSER for grant-level
          control.
        </AlertDescription>
      </Alert>
    );
  }

  if (kind === "repl") {
    return (
      <Alert>
        <Copy aria-hidden="true" />
        <AlertTitle>
          Replication role: uses publications, not table grants
        </AlertTitle>
        <AlertDescription>
          Streaming and logical replication are configured via CREATE
          PUBLICATION and CREATE SUBSCRIPTION, not GRANT. Per-object grants are
          not how access is controlled for this role.
        </AlertDescription>
      </Alert>
    );
  }

  return null;
};

const GrantsTopBar = ({
  databases,
  grantsPartial,
  kind,
  left,
  objects,
  onSelectDatabase,
  selectedDatabaseId,
  showBadge,
}: {
  databases: {
    id: string;
    name: string;
  }[];
  grantsPartial: boolean;
  kind: RoleKind;
  left: ReactNode;
  objects: GrantedObject[];
  onSelectDatabase: (value: string) => void;
  selectedDatabaseId: string | undefined;
  showBadge: boolean;
}) => (
  <div className="flex flex-wrap items-start justify-between gap-4">
    <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">{left}</div>
    {databases.length > 0 ? (
      <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
        {showBadge && !grantsPartial ? (
          <HeadlineBadge kind={kind} objects={objects} />
        ) : null}
        <DatabaseSelect
          databases={databases}
          onChange={onSelectDatabase}
          value={selectedDatabaseId}
        />
      </div>
    ) : null}
  </div>
);

const GrantsHeaderLeft = ({
  defaultRules,
  grantsPartial,
  isOverview,
  loading,
  onBack,
  ownedObjects,
  publicObjects,
  schemaIndex,
  totalDirect,
}: {
  defaultRules: DefaultPrivilegeRule[];
  grantsPartial: boolean;
  isOverview: boolean;
  loading: boolean;
  onBack: () => void;
  ownedObjects: OwnedObject[];
  publicObjects: GrantedObject[];
  schemaIndex: SchemaGrantGroup[];
  totalDirect: number;
}) => {
  if (loading) {
    return null;
  }

  if (!isOverview) {
    return <BackBar onBack={onBack} />;
  }

  const schemaCount = schemaIndex.filter((group) => !group.database).length;

  const indirectPaths =
    (ownedObjects.length > 0 ? 1 : 0) +
    (defaultRules.length > 0 ? 1 : 0) +
    (publicObjects.length > 0 ? 1 : 0);

  return (
    <OverviewLede
      grantsPartial={grantsPartial}
      indirectPaths={indirectPaths}
      schemaCount={schemaCount}
      totalDirect={totalDirect}
    />
  );
};

export { CharacterBanner, DatabaseSelect, GrantsHeaderLeft, GrantsTopBar };
