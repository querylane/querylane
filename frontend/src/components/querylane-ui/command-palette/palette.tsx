"use client";

import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import {
  CommandPaletteContext,
  type CommandPaletteController,
} from "@/components/querylane-ui/command-palette/context";
import {
  Command,
  CommandInput,
} from "@/components/querylane-ui/overlays/command/command";
import { CommandDialog } from "@/components/querylane-ui/overlays/command/dialog";
import { CommandList } from "@/components/querylane-ui/overlays/command/results";
import { useKeyboardShortcut } from "@/hooks/use-keyboard-shortcut";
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

function AdminCommandPaletteContent({
  onOpenChange,
}: {
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate({ from: "/" });
  const { navigationIds, selectedDatabase } = useDb();
  const [query, setQuery] = useState("");
  const commandRef = useRef<HTMLDivElement | null>(null);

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

  function close() {
    onOpenChange(false);
  }

  function navigateToPage(page: AdminPageId) {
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
  }

  function navigateToObject(object: (typeof databaseObjects)[number]) {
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
  }

  function navigateToRole(role: (typeof roles)[number]) {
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
  }

  return (
    <Command
      aria-label="Search tables, screens, roles, or saved queries"
      className="rounded-xl! p-0 [&_[data-querylane-slot=command-input-wrapper]]:p-0 [&_[data-querylane-slot=input-group-addon]]:pl-4! [&_[data-querylane-slot=input-group]]:h-[52px]! [&_[data-querylane-slot=input-group]]:rounded-none! [&_[data-querylane-slot=input-group]]:border-0! [&_[data-querylane-slot=input-group]]:border-b! [&_[data-querylane-slot=input-group]]:border-border! [&_[data-querylane-slot=input-group]]:bg-transparent! [&_[data-querylane-slot=input-group]]:shadow-none!"
      filter={false}
      onQueryChange={setQuery}
      query={query}
      ref={commandRef}
    >
      <div className="relative">
        <CommandInput
          aria-label="Search tables, screens, roles, or saved queries"
          className="pr-16 text-sm"
          placeholder="Jump to a table, screen, role, or saved query…"
        />
        <kbd className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
          esc
        </kbd>
      </div>
      <CommandList className="max-h-[380px] pb-1.5">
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
}

/**
 * Provides a single command-palette dialog for the whole shell and the ⌘K
 * shortcut that toggles it. Both the sidebar search trigger and any other
 * caller open it through {@link useCommandPalette}, so there is exactly one
 * dialog instance regardless of how many triggers exist.
 */
function CommandPaletteProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  useKeyboardShortcut("palette.open", () => {
    setOpen((currentOpen) => !currentOpen);
  });

  const controller: CommandPaletteController = {
    openPalette: () => {
      setOpen(true);
    },
  };

  return (
    <CommandPaletteContext.Provider value={controller}>
      {children}
      <CommandDialog
        className="top-[14%] w-[600px] max-w-[calc(100%-2.5rem)] gap-0 rounded-xl! border border-border p-0 shadow-lg sm:max-w-[600px]"
        description="Search tables, screens, and roles in the current Querylane scope."
        onOpenChange={setOpen}
        open={open}
        title="Search or jump to"
      >
        {open ? <AdminCommandPaletteContent onOpenChange={setOpen} /> : null}
      </CommandDialog>
    </CommandPaletteContext.Provider>
  );
}

export { CommandPaletteProvider };
