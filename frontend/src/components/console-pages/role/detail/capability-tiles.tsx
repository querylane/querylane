"use client";

import { Check } from "lucide-react";
import { SectionCard } from "@/components/console-pages/layout/console-layout";
import type { Capability } from "@/components/console-pages/role/detail/capabilities";
import { capabilities } from "@/components/console-pages/role/detail/capabilities";
import { cn } from "@/lib/utils";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

function capabilityTileClass(cap: Capability) {
  return cn(
    "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
    cap.on && cap.danger === true && "border-warning-500/30 bg-warning-500/5",
    cap.on && !(cap.danger === true) && "border-border bg-muted/30",
    !cap.on && "border-dashed border-border/50"
  );
}

function capabilityIconClass(cap: Capability) {
  return cn(
    "flex size-8 shrink-0 items-center justify-center rounded-md",
    cap.on &&
      cap.danger === true &&
      "bg-warning-500/15 text-warning-600 dark:text-warning-400",
    cap.on &&
      !(cap.danger === true) &&
      "bg-positive-500/15 text-positive-600 dark:text-positive-400",
    !cap.on && "bg-muted text-muted-foreground/40"
  );
}

function capabilityKeywordClass(cap: Capability) {
  return cn(
    "font-mono text-xs font-medium",
    cap.on && cap.danger === true && "text-warning-700 dark:text-warning-400",
    !cap.on && "text-muted-foreground"
  );
}

function capabilityValueClass(cap: Capability) {
  if (!cap.on) {
    return "text-muted-foreground/60";
  }

  return cap.danger === true
    ? "text-warning-700 dark:text-warning-400"
    : "text-foreground";
}

function CapabilityMarker({ cap }: { cap: Capability }) {
  if (cap.value !== undefined) {
    return (
      <span
        className={cn("shrink-0 font-mono text-xs", capabilityValueClass(cap))}
      >
        {cap.value}
      </span>
    );
  }

  if (cap.on) {
    return (
      <Check
        className={cn(
          "size-4 shrink-0",
          cap.danger === true
            ? "text-warning-600 dark:text-warning-400"
            : "text-positive-600 dark:text-positive-400"
        )}
      />
    );
  }

  return (
    <span className="shrink-0 tracking-wide text-(length:--text-micro) text-muted-foreground/50 uppercase">
      Off
    </span>
  );
}

function CapabilityTile({ cap }: { cap: Capability }) {
  const Icon = cap.icon;

  return (
    <div className={capabilityTileClass(cap)}>
      <span className={capabilityIconClass(cap)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <span className={capabilityKeywordClass(cap)}>{cap.keyword}</span>
        <p
          className={cn(
            "text-xs leading-snug",
            cap.on ? "text-muted-foreground" : "text-muted-foreground/50"
          )}
        >
          {cap.description}
        </p>
      </div>
      <CapabilityMarker cap={cap} />
    </div>
  );
}

function RoleAttributesCard({ role }: { role: Role }) {
  const caps = capabilities(role.attributes);

  return (
    <SectionCard
      description="Role-level attributes from pg_roles (LOGIN, SUPERUSER, …). They apply to the role itself and are never inherited through group membership."
      title="Role attributes"
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {caps.map((cap) => (
          <CapabilityTile cap={cap} key={cap.keyword} />
        ))}
      </div>
    </SectionCard>
  );
}

export { CapabilityTile, RoleAttributesCard };
