"use client";

import { useLocation, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useSidebar } from "@/components/querylane-ui/sidebar/context";
import { SidebarFooter } from "@/components/querylane-ui/sidebar/layout";
import { Sidebar } from "@/components/querylane-ui/sidebar/sidebar";
import { SidebarBrandHeader } from "@/components/shell/workspace-sidebar/brand-header";
import { ExplorerRailContent } from "@/components/shell/workspace-sidebar/explorer-rail";
import { SidebarFooterContent } from "@/components/shell/workspace-sidebar/footer";
import {
  buildNavLinkProps,
  getNavForScope,
  getNextStepHint,
} from "@/components/shell/workspace-sidebar/navigation";
import { SidebarNavigationContent } from "@/components/shell/workspace-sidebar/navigation-content";
import {
  buildSidebarPaths,
  type NavigationIds,
} from "@/components/shell/workspace-sidebar/paths";
import { resolveActivePage } from "@/components/shell/workspace-sidebar/resolve-active-page";
import { useSidebarFooterState } from "@/components/shell/workspace-sidebar/use-footer-state";
import { usePermissions } from "@/hooks/api/console";
import { resolveCurrentAdminPage } from "@/lib/admin/page";
import { pageFeatures, pages } from "@/lib/admin/permissions";
import type { AdminPageId } from "@/lib/admin/scope";
import { useDb } from "@/lib/database/context-state";

export function AppSidebar({ page }: { page?: AdminPageId | undefined }) {
  const location = useLocation({
    select: (loc) => ({
      pathname: loc.pathname,
      search: loc.search,
    }),
  });

  const router = useRouter();
  const { hoverRevealOpen, isMobile, setOpenMobile, state } = useSidebar();

  useEffect(
    function dismissMobileSidebarAfterNavigation() {
      if (!isMobile) {
        return undefined;
      }

      return router.subscribe("onResolved", (event) => {
        if (event.hrefChanged || event.pathChanged) {
          setOpenMobile(false);
        }
      });
    },
    [isMobile, router, setOpenMobile]
  );

  const { navigationIds, scopeLevel, viewLevel } = useDb();
  const ids: NavigationIds = navigationIds;
  const paths = buildSidebarPaths(ids);

  const active = resolveActivePage({
    search: location.search,
    pathname: location.pathname,
    paths,
    viewLevel,
  });

  const currentPage = resolveCurrentAdminPage({
    pathname: location.pathname,
    scope: viewLevel,
    value: location.search.page,
  });

  const linkProps = buildNavLinkProps({ currentPage, ids });
  const { aboutMetadata, footerError, retryFooter } = useSidebarFooterState();
  const isCollapsed = state === "collapsed" && !isMobile && !hoverRevealOpen;
  const { unavailableReason } = usePermissions();

  const sections = getNavForScope({
    active,
    paths,
    scopeLevel,
  }).map((section) => ({
    ...section,
    items: section.items.map((item) => {
      const disabledReason = unavailableReason(
        pages[item.key],
        pageFeatures[item.key]
      );

      return disabledReason === undefined
        ? item
        : { ...item, disabledReason, isDisabled: true };
    }),
  }));

  const nextStepHint = getNextStepHint(scopeLevel);

  const isDrillInMode =
    page === "database.explorer" ||
    page === "database.sql" ||
    page === "database.workbench";

  return (
    <Sidebar className="overflow-hidden" collapsible="offcanvas">
      <nav aria-label="Workspace" className="flex size-full min-h-0 flex-col">
        <SidebarBrandHeader />
        {isDrillInMode ? (
          <ExplorerRailContent backLink={linkProps["database.overview"]} />
        ) : (
          <SidebarNavigationContent
            linkProps={linkProps}
            nextStepHint={nextStepHint}
            sections={sections}
          />
        )}

        <SidebarFooter>
          <SidebarFooterContent
            aboutMetadata={aboutMetadata}
            footerError={footerError}
            isCollapsed={isCollapsed}
            onRetryFooter={retryFooter}
          />
        </SidebarFooter>
      </nav>
    </Sidebar>
  );
}
