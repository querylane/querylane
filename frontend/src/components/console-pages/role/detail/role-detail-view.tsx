"use client";

import { Link } from "@tanstack/react-router";
import { ChevronLeft, Crown, ShieldCheck } from "lucide-react";
import { BuiltinRoleBody } from "@/components/console-pages/role/detail/role-detail-builtins";
import { OrdinaryRoleKpis } from "@/components/console-pages/role/detail/role-detail-kpis";
import type { RoleDetailViewProps } from "@/components/console-pages/role/detail/role-detail-model";
import { RolePartialAccessAlert } from "@/components/console-pages/role/detail/role-detail-shared";
import { OrdinaryRoleTabs } from "@/components/console-pages/role/detail/role-detail-tabs";
import { RoleAvatar } from "@/components/console-pages/role/role-avatar";
import { Badge } from "@/components/ui/querylane/content/badge";
import type { deriveRoleKind } from "@/lib/roles/kinds";
import { ROLE_KIND_LABEL, ROLE_KIND_TOOLTIP } from "@/lib/roles/kinds";
import type { passwordExpiryStatus } from "@/lib/roles/password-expiry";
import { expiryPresentation } from "@/lib/roles/password-expiry";
import type { PredefinedRoleInfo } from "@/lib/roles/predefined";
import type { RoleAttributes } from "@/protogen/querylane/console/v1alpha1/role_pb";

const OwnerBadge = ({
  count,
  partial,
}: {
  count: number;
  partial: boolean;
}) => {
  if (count === 0) {
    return null;
  }

  const title = partial
    ? `Showing ${count} owned object${count === 1 ? "" : "s"} from available results; more may exist`
    : `Owns ${count} object${count === 1 ? "" : "s"} — implicit full privileges on each`;

  return (
    <Badge presentation="warning" title={title} variant="outline">
      <Crown className="size-3" />
      OWNER · {count}
      {partial ? " Partial" : null}
    </Badge>
  );
};

const RoleHero = ({
  attributes,
  builtinInfo,
  comment,
  expiry,
  isSystem,
  kind,
  ownedCount,
  ownedPartial,
  roleName,
}: {
  attributes: RoleAttributes | undefined;
  builtinInfo: PredefinedRoleInfo | null;
  comment: string;
  expiry: ReturnType<typeof passwordExpiryStatus>;
  isSystem: boolean;
  kind: ReturnType<typeof deriveRoleKind>;
  ownedCount: number;
  ownedPartial: boolean;
  roleName: string;
}) => {
  const systemDescription =
    builtinInfo?.summary ?? "Built-in PostgreSQL role — ships in the cluster.";

  return (
    <div className="flex items-start gap-4">
      <RoleAvatar kind={kind} size="lg" />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-mono text-2xl font-semibold tracking-tight">
            {roleName}
          </h1>
          <Badge title={ROLE_KIND_TOOLTIP[kind]} variant="secondary">
            {ROLE_KIND_LABEL[kind]}
          </Badge>
          {isSystem && builtinInfo ? (
            <Badge
              title={`Available since ${builtinInfo.since}`}
              variant="outline"
            >
              {builtinInfo.since}+
            </Badge>
          ) : null}
          <OwnerBadge count={ownedCount} partial={ownedPartial} />
          {attributes?.validUntil ? (
            <Badge
              presentation={expiryPresentation(expiry.state)}
              variant="outline"
            >
              {expiry.label}
            </Badge>
          ) : null}
        </div>
        {isSystem ? (
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0" />
            <span>{systemDescription}</span>
          </div>
        ) : null}
        {!isSystem && comment ? (
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <span>{comment}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
};

const RoleDetailView = (props: RoleDetailViewProps) => {
  const {
    builtinInfo,
    builtinParentDetails,
    databases,
    effectiveDb,
    effectiveDbId,
    grantObjects,
    grantsError,
    grantsPending,
    instanceId,
    isSystem,
    memberRows,
    role,
    setChosenDbId,
  } = props;

  return (
    <div className="flex flex-col gap-6">
      <Link
        className="inline-flex w-fit flex-row items-center gap-1 text-sm leading-none text-muted-foreground hover:text-foreground"
        params={{ instanceId }}
        search={{}}
        to="/instances/$instanceId/roles"
      >
        <ChevronLeft className="size-4 shrink-0" />
        <span>All roles</span>
      </Link>

      <RoleHero
        attributes={props.attributes}
        builtinInfo={builtinInfo}
        comment={props.comment}
        expiry={props.expiry}
        isSystem={isSystem}
        kind={props.kind}
        ownedCount={props.ownedObjects.length}
        ownedPartial={props.ownedPartial}
        roleName={role.roleName}
      />

      {props.partialAccess &&
      (props.isSystem || props.section !== "access-map") ? (
        <RolePartialAccessAlert
          databaseName={effectiveDb?.name ?? "the selected database"}
        />
      ) : null}

      {isSystem ? (
        <BuiltinRoleBody
          builtinInfo={builtinInfo}
          databaseName={effectiveDb?.name}
          databases={databases}
          grantObjects={grantObjects}
          grantsError={grantsError}
          grantsPending={grantsPending}
          instanceId={instanceId}
          members={memberRows}
          onSelectDatabase={setChosenDbId}
          parents={builtinParentDetails}
          role={role}
          selectedDatabaseId={effectiveDbId ?? undefined}
        />
      ) : (
        <>
          <OrdinaryRoleKpis {...props} />
          <OrdinaryRoleTabs {...props} />
        </>
      )}
    </div>
  );
};

export { RoleDetailView };
