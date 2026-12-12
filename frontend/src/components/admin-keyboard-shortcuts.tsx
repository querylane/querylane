"use client";

import { useNavigate } from "@tanstack/react-router";
import { useSidebar } from "@/components/querylane-ui/sidebar-context";
import { usePermissions } from "@/hooks/api/console";
import { useKeyboardShortcut } from "@/hooks/use-keyboard-shortcut";
import {
  navigateToCanonicalAdminTarget,
  resolveCanonicalAdminPageTarget,
} from "@/lib/admin-navigation";
import type { AdminPageId } from "@/lib/admin-page";
import { useDb } from "@/lib/db-context-state";
import { handleNavigationResult } from "@/lib/navigation-errors";
import { pages } from "@/lib/page-permissions";

function AdminKeyboardShortcuts() {
  const navigate = useNavigate({ from: "/" });
  const { navigationIds } = useDb();
  const { toggleSidebar } = useSidebar();
  const { can } = usePermissions();

  function navigateToPage(page: AdminPageId) {
    if (!can(pages[page])) {
      return;
    }
    const target = resolveCanonicalAdminPageTarget({
      ids: navigationIds,
      page,
    });
    if (!target) {
      return;
    }
    handleNavigationResult(
      navigateToCanonicalAdminTarget(navigate, target, { targetPage: page }),
      { area: `admin-keyboard-shortcuts.${page}` }
    );
  }

  useKeyboardShortcut("navigation.data-explorer", () => {
    navigateToPage("database.explorer");
  });
  useKeyboardShortcut("navigation.database-overview", () => {
    navigateToPage("database.overview");
  });
  useKeyboardShortcut("navigation.roles", () => {
    navigateToPage("instance.roles");
  });
  useKeyboardShortcut("navigation.extensions", () => {
    navigateToPage("database.extensions");
  });
  useKeyboardShortcut("navigation.configuration", () => {
    navigateToPage("instance.configuration");
  });
  useKeyboardShortcut("navigation.instance-overview", () => {
    navigateToPage("instance.overview");
  });
  useKeyboardShortcut("navigation.sql-workbench", () => {
    navigateToPage("database.sql");
  });
  useKeyboardShortcut("sidebar.toggle", toggleSidebar);

  return null;
}

export { AdminKeyboardShortcuts };
