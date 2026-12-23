"use client";

import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { CommandPaletteController } from "@/components/shell/command-palette/context";
import { CommandPaletteContext } from "@/components/shell/command-palette/context";
import {
  Command,
  CommandInput,
} from "@/components/ui/querylane/overlays/command/command";
import { CommandDialog } from "@/components/ui/querylane/overlays/command/dialog";
import { CommandList } from "@/components/ui/querylane/overlays/command/results";
import { useKeyboardShortcut } from "@/hooks/use-keyboard-shortcut";
import { useMountResource } from "@/hooks/use-mount-resource";
import { useUiShortcut as useShortcut } from "@/hooks/use-ui-shortcut";
import { navigateToCanonicalAdminTarget } from "@/lib/admin/navigation";
import type { AdminPageId } from "@/lib/admin/scope";
import { resolveCanonicalAdminPageTarget } from "@/lib/admin/target";
import { useDb } from "@/lib/database/context-state";
import { roleIdOf } from "@/lib/roles/members";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { PaletteSearchFeedback } from "./feedback";
import {
  DatabaseObjectGroup,
  NavigationTargetGroup,
  RoleCommandGroup,
} from "./groups";
import { selectNavigationTargets } from "./navigation";
import { useCommandPaletteData } from "./search";

const AdminCommandPaletteContent = ({
  onOpenChange,
}: {
  onOpenChange: (open: boolean) => void;
}) => {
  const navigate = useNavigate({ from: "/" });
  const { navigationIds, selectedDatabase } = useDb();
  const [query, setQuery] = useState("");
  const commandRef = useRef<HTMLDivElement | null>(null);

  const close = () => {
    onOpenChange(false);
  };

  useShortcut("mod+k", close, {
    layer: commandRef,
    description: "Close command palette",
  });

  const instanceId = navigationIds.instanceId ?? "";
  const databaseId = navigationIds.databaseId ?? "";
  const databaseLabel = selectedDatabase?.name ?? databaseId;
  const normalizedQuery = query.trim().toLowerCase();

  const {
    can,
    catalogQuery,
    databaseObjects,
    hasCatalogFeedback,
    hasRoleSearch,
    roles,
    rolesQuery,
  } = useCommandPaletteData({
    databaseId,
    databaseLabel,
    instanceId,
    normalizedQuery,
  });

  const navigationTargets = selectNavigationTargets(
    navigationIds,
    normalizedQuery,
    can
  );

  const navigateToPage = (page: AdminPageId) => {
    const target = resolveCanonicalAdminPageTarget({
      ids: navigationIds,
      page,
    });

    if (!target) {
      return;
    }

    handleNavigationResult(
      navigateToCanonicalAdminTarget(navigate, target, { targetPage: page }),
      { area: "admin-command-palette.page" }
    );

    close();
  };

  const navigateToObject = (object: (typeof databaseObjects)[number]) => {
    if (!(instanceId && databaseId)) {
      return;
    }

    handleNavigationResult(
      navigate({
        params: { databaseId, instanceId },
        search: {
          category: object.kind === "view" ? "views" : "tables",
          name: object.objectId,
          schema: object.schemaId,
        },
        to: "/instances/$instanceId/databases/$databaseId/explorer",
      }),
      { area: "admin-command-palette.object" }
    );

    close();
  };

  const navigateToRole = (role: (typeof roles)[number]) => {
    if (!instanceId) {
      return;
    }

    handleNavigationResult(
      navigate({
        params: { instanceId, roleId: roleIdOf(role) },
        to: "/instances/$instanceId/roles/$roleId",
      }),
      { area: "admin-command-palette.role" }
    );

    close();
  };

  return (
    <Command
      aria-label="Search tables, screens, roles, or saved queries"
      filter={false}
      onQueryChange={setQuery}
      presentation="palette"
      query={query}
      ref={commandRef}
    >
      <div className="relative">
        <CommandInput
          aria-label="Search tables, screens, roles, or saved queries"
          placeholder="Jump to a table, screen, role, or saved query…"
          presentation="palette"
        />
        <kbd className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
          esc
        </kbd>
      </div>
      <CommandList presentation="palette">
        <NavigationTargetGroup
          onSelect={navigateToPage}
          targets={navigationTargets}
        />
        <DatabaseObjectGroup
          databaseLabel={databaseLabel}
          objects={databaseObjects}
          onSelect={navigateToObject}
        />
        <RoleCommandGroup onSelect={navigateToRole} roles={roles} />

        <PaletteSearchFeedback
          catalogError={catalogQuery.error}
          catalogIsPending={catalogQuery.isPending}
          hasDatabaseScope={hasCatalogFeedback}
          hasRoleSearch={hasRoleSearch}
          rolesError={rolesQuery.error}
          rolesIsPending={rolesQuery.isPending}
        />
      </CommandList>
    </Command>
  );
};

/**
 * Provides a single command-palette dialog for the whole shell and the ⌘K
 * shortcut that toggles it. Both the sidebar search trigger and any other
 * caller open it through {@link useCommandPalette}, so there is exactly one
 * dialog instance regardless of how many triggers exist.
 */
const CommandPaletteProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [open, setOpen] = useState(false);

  useKeyboardShortcut("palette.open", () => {
    setOpen((currentOpen) => !currentOpen);
  });

  const controller: CommandPaletteController = useMountResource(() => ({
    openPalette: () => {
      setOpen(true);
    },
  }));

  return (
    <CommandPaletteContext.Provider value={controller}>
      {children}
      <CommandDialog
        description="Search tables, screens, and roles in the current Querylane scope."
        onOpenChange={setOpen}
        open={open}
        presentation="palette"
        title="Search or jump to"
      >
        {open ? <AdminCommandPaletteContent onOpenChange={setOpen} /> : null}
      </CommandDialog>
    </CommandPaletteContext.Provider>
  );
};

export { CommandPaletteProvider };
