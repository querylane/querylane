"use client";

import { useNavigate } from "@tanstack/react-router";
import { useSidebar } from "@/components/ui/querylane/sidebar/context";
import { usePermissions } from "@/hooks/api/console";
import { useKeyboardShortcut } from "@/hooks/use-keyboard-shortcut";
import { navigateToCanonicalAdminTarget } from "@/lib/admin/navigation";
import { pages } from "@/lib/admin/permissions";
import type { AdminPageId } from "@/lib/admin/scope";
import { resolveCanonicalAdminPageTarget } from "@/lib/admin/target";
import { useDb } from "@/lib/database/context-state";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";

const AdminKeyboardShortcuts = () => {
  const navigate = useNavigate({ from: "/" });
  const { navigationIds } = useDb();
  const { toggleSidebar } = useSidebar();
  const { can } = usePermissions();

  const navigateToPage = (page: AdminPageId) => {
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
  };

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
};

export { AdminKeyboardShortcuts };
