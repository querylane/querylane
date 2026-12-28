"use client";

import { ChevronRight } from "lucide-react";
import {
  CommandGroup,
  CommandItem,
} from "@/components/ui/querylane/overlays/command/results";
import { formatRows } from "@/features/data-explorer/format-rows";
import type { AdminPageId } from "@/lib/admin/scope";
import { normalizeEstimatedRowCount } from "@/lib/resources/format";
import { deriveRoleKind, ROLE_KIND_LABEL } from "@/lib/roles/kinds";
import type { NavigationTarget } from "./navigation";
import type { CatalogObject, PaletteRole } from "./search";

const NavigationTargetGroup = ({
  onSelect,
  targets,
}: {
  onSelect: (page: AdminPageId) => void;
  targets: readonly NavigationTarget[];
}) => {
  if (targets.length === 0) {
    return null;
  }

  return (
    <CommandGroup heading="Go to" presentation="palette">
      {targets.map((target) => {
        const selectTarget = () => {
          onSelect(target.page);
        };

        return (
          <CommandItem
            key={target.page}
            onSelect={selectTarget}
            presentation="palette"
            value={target.label}
          >
            <ChevronRight className="size-3.5 text-muted-foreground" />
            <span className="text-(length:--text-caption)">{target.label}</span>
            <span className="ml-auto text-(length:--text-label-md) text-muted-foreground">
              {target.summary}
            </span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
};

const databaseObjectRowCount = (object: CatalogObject) => {
  const rowCount = normalizeEstimatedRowCount(object.rowCount);

  return object.kind === "view" && rowCount === 0
    ? "— rows"
    : `${formatRows(rowCount)} rows`;
};

const DatabaseObjectGroup = ({
  databaseLabel,
  objects,
  onSelect,
}: {
  databaseLabel: string;
  objects: CatalogObject[];
  onSelect: (object: CatalogObject) => void;
}) => {
  if (objects.length === 0) {
    return null;
  }

  return (
    <CommandGroup heading="Tables" presentation="palette">
      {objects.map((object) => {
        const label = `${databaseLabel}.${object.schemaId}.${object.objectId}`;

        const selectObject = () => {
          onSelect(object);
        };

        return (
          <CommandItem
            key={object.name ?? label}
            onSelect={selectObject}
            presentation="palette"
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
};

const RoleCommandGroup = ({
  onSelect,
  roles,
}: {
  onSelect: (role: PaletteRole) => void;
  roles: PaletteRole[];
}) => {
  if (roles.length === 0) {
    return null;
  }

  return (
    <CommandGroup heading="Roles" presentation="palette">
      {roles.map((role) => {
        const selectRole = () => {
          onSelect(role);
        };

        return (
          <CommandItem
            key={role.name}
            onSelect={selectRole}
            presentation="palette"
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
        );
      })}
    </CommandGroup>
  );
};

export { DatabaseObjectGroup, NavigationTargetGroup, RoleCommandGroup };
