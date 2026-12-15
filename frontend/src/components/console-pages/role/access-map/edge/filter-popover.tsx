"use client";

import { cn } from "cn";
import { SlidersHorizontal } from "lucide-react";
import { useId } from "react";
import { edgeToneClass } from "@/components/console-pages/role/access-map/edge/appearance";
import type { RolesAccessMapEdgeTone } from "@/components/console-pages/role/access-map/edge-records";
import { Switch } from "@/components/ui/forms/switch";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Label } from "@/components/ui/querylane/forms/label";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/querylane/overlays/popover";

const EDGE_FILTERS: {
  description: string;
  label: string;
  tone: RolesAccessMapEdgeTone;
}[] = [
  {
    description: "Role inheritance from pg_auth_members.",
    label: "Members",
    tone: "member",
  },
  {
    description: "Explicit object privileges.",
    label: "Direct grants",
    tone: "direct",
  },
  {
    description: "Objects owned by roles.",
    label: "Owned objects",
    tone: "owner",
  },
  {
    description: "Privileges granted to PUBLIC.",
    label: "Public grants",
    tone: "public",
  },
  {
    description: "Privileges for future objects.",
    label: "Default privileges",
    tone: "default",
  },
];

const AccessFiltersPopover = ({
  builtInRoleCount,
  edgeVisibility,
  onShowBuiltInRolesChange,
  onToggle,
  showBuiltInRoles,
}: {
  builtInRoleCount: number;
  edgeVisibility: Record<RolesAccessMapEdgeTone, boolean>;
  onShowBuiltInRolesChange: (visible: boolean) => void;
  onToggle: (tone: RolesAccessMapEdgeTone, visible: boolean) => void;
  showBuiltInRoles: boolean;
}) => {
  const builtInRolesSwitchId = useId();

  const hiddenEdgeCount = EDGE_FILTERS.filter(
    (filter) => !edgeVisibility[filter.tone]
  ).length;

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            aria-label={
              hiddenEdgeCount > 0
                ? `View, ${hiddenEdgeCount} ${
                    hiddenEdgeCount === 1 ? "filter" : "filters"
                  } hidden`
                : undefined
            }
            className={hiddenEdgeCount > 0 ? "min-w-24" : undefined}
            size="sm"
            type="button"
            variant="outline"
          >
            <SlidersHorizontal className="size-3.5" />
            View
            {hiddenEdgeCount > 0 ? (
              <span
                aria-hidden="true"
                className="rounded-full bg-muted px-1.5 font-mono text-xs text-muted-foreground"
              >
                {hiddenEdgeCount}
              </span>
            ) : null}
          </Button>
        }
      />
      <PopoverContent align="start" className="w-72" presentation="compact">
        <PopoverHeader>
          <PopoverTitle>Access filters</PopoverTitle>
        </PopoverHeader>
        <div className="grid gap-2">
          {builtInRoleCount > 0 ? (
            <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg p-2 hover:bg-muted">
              <div className="min-w-0">
                <Label htmlFor={builtInRolesSwitchId} presentation="compact">
                  Built-in roles
                </Label>
                <p className="truncate text-xs text-muted-foreground">
                  Show {builtInRoleCount} PostgreSQL-provided role
                  {builtInRoleCount === 1 ? "" : "s"}.
                </p>
              </div>
              <Switch
                checked={showBuiltInRoles}
                id={builtInRolesSwitchId}
                onCheckedChange={onShowBuiltInRolesChange}
                size="sm"
              />
            </div>
          ) : null}
          {EDGE_FILTERS.map((filter) => {
            const switchId = `role-access-map-${filter.tone}`;

            const handleToneChange = (checked: boolean) => {
              onToggle(filter.tone, checked);
            };

            return (
              <div
                className="flex min-w-0 items-center justify-between gap-3 rounded-lg p-2 hover:bg-muted"
                key={filter.tone}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-0 w-8 border-t-2",
                      edgeToneClass(filter.tone)
                    )}
                  />
                  <div className="min-w-0">
                    <Label htmlFor={switchId} presentation="compact">
                      {filter.label}
                    </Label>
                    <p className="truncate text-xs text-muted-foreground">
                      {filter.description}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={edgeVisibility[filter.tone]}
                  id={switchId}
                  onCheckedChange={handleToneChange}
                  size="sm"
                />
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export { AccessFiltersPopover };
