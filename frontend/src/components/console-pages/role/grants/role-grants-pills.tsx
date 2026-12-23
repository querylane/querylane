"use client";

import type { PillState } from "@/components/console-pages/role/grants/model/privilege-density";
import { densityState } from "@/components/console-pages/role/grants/model/privilege-density";
import {
  privAbbr,
  privTone,
  privTooltip,
} from "@/components/console-pages/role/grants/model/privilege-labels";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { dedupePrivileges } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { Tooltip, TooltipContent } from "@/components/ui/overlays/tooltip";
import { Button } from "@/components/ui/querylane/buttons/button";
import { PrivilegePillTrigger } from "@/components/ui/querylane/tables/privilege-pill";
import { isNonEmptyString } from "@/lib/value-guards";

const AbbrPill = ({
  count,
  grantable,
  name,
  state,
}: {
  count?: number | undefined;
  grantable?: boolean | undefined;
  name: string;
  state: PillState;
}) => {
  const abbr = privAbbr(name);

  const tooltip =
    grantable === true
      ? `${privTooltip(name)} · WITH GRANT OPTION`
      : privTooltip(name);

  const tone = privTone(name);

  return (
    <Tooltip>
      <PrivilegePillTrigger
        counted={count !== undefined}
        state={state}
        tone={tone}
      >
        {abbr}
        {state !== "none" && grantable === true ? (
          <span className="leading-none font-bold">+</span>
        ) : null}
        {state !== "none" && count !== undefined ? (
          <span className="text-xs opacity-80">{count.toLocaleString()}</span>
        ) : null}
      </PrivilegePillTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
};

const DensityStrip = ({
  columns,
  counts,
  total,
}: {
  columns: string[];
  counts: Record<string, number>;
  total: number;
}) => {
  if (columns.length === 0) {
    return null;
  }

  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {columns.map((name) => {
        const count = counts[name] ?? 0;
        const state = densityState(count, total);

        return (
          <AbbrPill
            count={state === "none" ? undefined : count}
            key={name}
            name={name}
            state={state}
          />
        );
      })}
    </span>
  );
};

const HeldPillStrip = ({
  columns,
  object,
}: {
  columns: string[];
  object: GrantedObject;
}) => {
  const held = new Map(
    dedupePrivileges(object.privileges).map((p) => [p.name, p.grantable])
  );

  const ordered = columns.filter((name) => held.has(name));

  if (ordered.length === 0) {
    return (
      <span className="font-mono text-xs text-muted-foreground/50 italic">
        no privileges
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {ordered.map((name) => (
        <AbbrPill
          grantable={held.get(name)}
          key={name}
          name={name}
          state="held"
        />
      ))}
    </span>
  );
};

const FilterChip = ({
  active,
  label,
  onToggle,
}: {
  active: boolean;
  label: string;
  onToggle: () => void;
}) => (
  <Button
    aria-pressed={active}
    className="h-[22px]"
    onClick={onToggle}
    presentation="privilege"
    size="xs"
    type="button"
    variant={active ? "secondary" : "outline"}
  >
    {label}
  </Button>
);

const CountPill = ({
  partial = false,
  unit,
  value,
}: {
  partial?: boolean;
  unit?: string | undefined;
  value: number;
}) => (
  <span className="inline-flex h-[18px] items-center gap-1 rounded-full border border-border bg-secondary px-1.75 font-mono text-xs font-medium tracking-label text-muted-foreground">
    {value.toLocaleString()}
    {isNonEmptyString(unit) ? (
      <span className="font-normal">
        {unit}
        {value === 1 ? "" : "s"}
      </span>
    ) : null}
    {partial ? <span className="font-sans">Partial</span> : null}
  </span>
);

export { AbbrPill, CountPill, DensityStrip, FilterChip, HeldPillStrip };
