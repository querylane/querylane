"use client";

import { ChevronRight } from "lucide-react";
import {
  CommandGroup,
  CommandItem,
} from "@/components/querylane-ui/overlays/command/results";
import { formatRows } from "@/features/data-explorer/format-rows";
import type { AdminPageId } from "@/lib/admin/scope";
import { normalizeEstimatedRowCount } from "@/lib/resources/format";
import { deriveRoleKind, ROLE_KIND_LABEL } from "@/lib/roles/kinds";
import type { NavigationTarget } from "./navigation";
import type { CatalogObject, PaletteRole } from "./search";

const COMMAND_GROUP_CLASS_NAME =
  "p-0 **:data-[querylane-slot=command-group-label]:px-4 **:data-[querylane-slot=command-group-label]:pt-2.5 **:data-[querylane-slot=command-group-label]:pb-1 **:data-[querylane-slot=command-group-label]:font-semibold **:data-[querylane-slot=command-group-label]:text-(length:--text-micro-lg) **:data-[querylane-slot=command-group-label]:uppercase **:data-[querylane-slot=command-group-label]:tracking-section";

const COMMAND_ITEM_CLASS_NAME =
  "rounded-none! px-4 py-2 [&>svg:last-child]:hidden";

function NavigationTargetGroup({
  onSelect,
  targets,
}: {
  onSelect: (page: AdminPageId) => void;
  targets: readonly NavigationTarget[];
}) {
  if (targets.length === 0) {
    return null;
  }

  return (
    <CommandGroup className={COMMAND_GROUP_CLASS_NAME} heading="Go to">
      {targets.map((target) => (
        <CommandItem
          className={COMMAND_ITEM_CLASS_NAME}
          key={target.page}
          onSelect={() => {
            onSelect(target.page);
          }}
          value={target.label}
        >
          <ChevronRight className="size-3.5 text-muted-foreground" />
          <span className="text-(length:--text-caption)">{target.label}</span>
          <span className="ml-auto text-(length:--text-label-md) text-muted-foreground">
            {target.summary}
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

function databaseObjectRowCount(object: CatalogObject) {
  const rowCount = normalizeEstimatedRowCount(object.rowCount);

  return object.kind === "view" && rowCount === 0
    ? "— rows"
    : `${formatRows(rowCount)} rows`;
}

function DatabaseObjectGroup({
  databaseLabel,
  objects,
  onSelect,
}: {
  databaseLabel: string;
  objects: CatalogObject[];
  onSelect: (object: CatalogObject) => void;
}) {
  if (objects.length === 0) {
    return null;
  }

  return (
    <CommandGroup className={COMMAND_GROUP_CLASS_NAME} heading="Tables">
      {objects.map((object) => {
        const label = `${databaseLabel}.${object.schemaId}.${object.objectId}`;

        return (
          <CommandItem
            className={COMMAND_ITEM_CLASS_NAME}
            key={object.name ?? label}
            onSelect={() => {
              onSelect(object);
            }}
            value={label}
          >
            <ChevronRight className="size-3.5 text-muted-foreground" />
            <span className="font-mono text-(length:--text-caption)">
              {label}
            </span>
            <span className="ml-auto text-(length:--text-label-md) text-muted-foreground">
              {databaseObjectRowCount(object)}
            </span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}

function RoleCommandGroup({
  onSelect,
  roles,
}: {
  onSelect: (role: PaletteRole) => void;
  roles: PaletteRole[];
}) {
  if (roles.length === 0) {
    return null;
  }

  return (
    <CommandGroup className={COMMAND_GROUP_CLASS_NAME} heading="Roles">
      {roles.map((role) => (
        <CommandItem
          className={COMMAND_ITEM_CLASS_NAME}
          key={role.name}
          onSelect={() => {
            onSelect(role);
          }}
          value={role.roleName}
        >
          <ChevronRight className="size-3.5 text-muted-foreground" />
          <span className="font-mono text-(length:--text-caption)">
            {role.roleName}
          </span>
          <span className="ml-auto text-(length:--text-label-md) text-muted-foreground">
            {ROLE_KIND_LABEL[deriveRoleKind(role)].toLowerCase()}
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

export { DatabaseObjectGroup, NavigationTargetGroup, RoleCommandGroup };
