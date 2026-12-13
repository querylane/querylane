"use client";

import {
  Crown,
  Globe,
  KeyRound,
  Network,
  ShieldCheck,
  ShieldExclamationPoint,
} from "lucide-react";
import type { ComponentType } from "react";
import type { RelatedRole } from "@/components/console-pages/role/detail/related-roles";
import type { Section } from "@/components/console-pages/role/detail/role-detail-model";
import type { FacetState } from "@/components/console-pages/role/grants/model/facets";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import type { PredefinedRoleInfo } from "@/lib/roles/predefined";

interface AccessSourceRow {
  active: boolean;
  detail: string;
  icon: ComponentType<{ className?: string }>;
  jump?: { label: string; section: Section } | undefined;
  label: string;
  scope: "cluster" | "database";
  status: string;
  tone: "danger" | "active";
}

const GRANTS_JUMP = { label: "Grants", section: "grants" } as const;

function facetAccessActive(state: FacetState, count: number) {
  return state === "ready" && count > 0;
}

function facetAccessJump(state: FacetState, count: number) {
  return state === "idle" || count > 0 ? GRANTS_JUMP : undefined;
}

function facetAccessStatus(state: FacetState, count: number) {
  if (state === "idle") {
    return "Load";
  }

  return String(count);
}

function ownedAccessDetail(state: FacetState, count: number) {
  if (state === "idle") {
    return "Open Grants to load owned objects.";
  }

  if (count > 0) {
    return "Implicit full privileges on the objects it owns.";
  }

  return "Owns no objects here.";
}

function publicAccessDetail(state: FacetState) {
  if (state === "idle") {
    return "Open Grants to load PUBLIC grants.";
  }

  return "Everyone — including this role — holds these.";
}

function directAccessDetail({
  deferred,
  effectiveDb,
}: {
  deferred: boolean;
  effectiveDb: { id: string; name: string } | null;
}) {
  if (deferred) {
    return "Open Grants to load direct grants.";
  }

  if (effectiveDb) {
    return "Explicit object privileges granted to this role.";
  }

  return "No database selected.";
}

function directAccessStatus({
  count,
  deferred,
  ready,
}: {
  count: number;
  deferred: boolean;
  ready: boolean;
}) {
  if (deferred) {
    return "Load";
  }

  if (ready) {
    return String(count);
  }

  return "—";
}

function buildAccessRows({
  belongsTo,
  builtinActive,
  builtinDetail,
  builtinInfo,
  builtinParents,
  effectiveDb,
  grantObjects,
  grantsDeferred = false,
  grantsReady,
  isSuperuser,
  ownedCount,
  ownedState = "ready",
  publicCount,
  publicGrantsState = "ready",
}: {
  belongsTo: RelatedRole[];
  builtinActive: boolean;
  builtinDetail: string;
  builtinInfo: PredefinedRoleInfo | null;
  builtinParents: string[];
  effectiveDb: { id: string; name: string } | null;
  grantObjects: GrantedObject[];
  grantsDeferred?: boolean | undefined;
  grantsReady: boolean;
  isSuperuser: boolean;
  ownedCount: number;
  ownedState?: FacetState | undefined;
  publicCount: number;
  publicGrantsState?: FacetState | undefined;
}) {
  return [
    {
      active: isSuperuser,
      detail: isSuperuser
        ? "Bypasses every permission check — full access to everything."
        : "Not a superuser.",
      icon: ShieldExclamationPoint,
      label: "Superuser bypass",
      scope: "cluster",
      status: isSuperuser ? "Active" : "—",
      tone: "danger",
    },
    {
      active: builtinActive,
      detail: builtinDetail,
      icon: ShieldCheck,
      jump:
        builtinInfo === null && builtinParents.length > 0
          ? { label: "Membership", section: "members" }
          : undefined,
      label: "Built-in role powers",
      scope: "cluster",
      status: builtinActive ? "Active" : "—",
      tone: "danger",
    },
    {
      active: belongsTo.length > 0,
      detail:
        belongsTo.length > 0
          ? "Inherits the access of its parent roles."
          : "Not a member of any other role.",
      icon: Network,
      jump:
        belongsTo.length > 0
          ? { label: "Membership", section: "members" }
          : undefined,
      label: "Inherited (membership)",
      scope: "cluster",
      status: String(belongsTo.length),
      tone: "active",
    },
    {
      active: facetAccessActive(ownedState, ownedCount),
      detail: ownedAccessDetail(ownedState, ownedCount),
      icon: Crown,
      jump: facetAccessJump(ownedState, ownedCount),
      label: "Owns objects",
      scope: "database",
      status: facetAccessStatus(ownedState, ownedCount),
      tone: "active",
    },
    {
      active: grantObjects.length > 0,
      detail: directAccessDetail({
        deferred: grantsDeferred,
        effectiveDb,
      }),
      icon: KeyRound,
      jump: { label: "Grants", section: "grants" },
      label: "Direct grants",
      scope: "database",
      status: directAccessStatus({
        count: grantObjects.length,
        deferred: grantsDeferred,
        ready: grantsReady,
      }),
      tone: "active",
    },
    {
      active: facetAccessActive(publicGrantsState, publicCount),
      detail: publicAccessDetail(publicGrantsState),
      icon: Globe,
      jump: facetAccessJump(publicGrantsState, publicCount),
      label: "PUBLIC (everyone)",
      scope: "database",
      status: facetAccessStatus(publicGrantsState, publicCount),
      tone: "active",
    },
  ] satisfies AccessSourceRow[];
}

export type { AccessSourceRow };

export { buildAccessRows };
