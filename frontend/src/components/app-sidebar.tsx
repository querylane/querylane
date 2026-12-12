"use client";

import {
  Link,
  type RegisteredRouter,
  useLocation,
  useRouter,
} from "@tanstack/react-router";
import { useShortcutHint } from "@ui-sdk/react/shortcuts";
import {
  ArrowLeftIcon,
  ChevronsUpDown,
  HardDrive,
  InfoIcon,
  Search,
  TriangleExclamationPoint,
} from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { AppInlineError } from "@/components/app-error-view";
import { Logo } from "@/components/logo";
import { Button } from "@/components/querylane-ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/querylane-ui/combobox";
import { createComboboxItems } from "@/components/querylane-ui/combobox-items";
import { useCommandPalette } from "@/components/querylane-ui/command-palette-context";
import { OverflowTooltip } from "@/components/querylane-ui/overflow-tooltip";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/querylane-ui/sidebar";
import { useSidebar } from "@/components/querylane-ui/sidebar-context";
import {
  buildNavLinkProps,
  buildNavLinkSearch,
  getNavForScope,
  getNextStepHint,
  type NavLinkProps,
} from "@/components/sidebar-navigation";
import {
  buildNavActiveState,
  buildSidebarPaths,
  type NavActiveState,
  type NavigationIds,
  type NavKey,
  type NavSection,
  type SidebarPaths,
} from "@/components/sidebar-paths";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  CONSOLE_CONFIG_STATIC_QUERY_OPTIONS,
  useGetConsoleConfigQuery,
  usePermissions,
} from "@/hooks/api/console";
import { buildCanonicalRolesSearch } from "@/lib/admin-navigation";
import {
  type AdminPageId,
  type InstanceLayoutSearch,
  resolveCurrentAdminPage,
  resolveRequestedAdminPageForScope,
} from "@/lib/admin-page";
import {
  type QuerylaneAboutMetadata,
  resolveQuerylaneAboutMetadata,
} from "@/lib/app-metadata";
import { assertNever } from "@/lib/assert-never";
import { useDb } from "@/lib/db-context-state";
import type { ScopeLevel } from "@/lib/db-navigation";
import type { PostgresDatabase } from "@/lib/db-resource-mappers";
import { useExplorerSidebarSlotRegistration } from "@/lib/explorer-sidebar-slot-context";
import { pageFeatures, pages } from "@/lib/page-permissions";
import { preloadRouteCode } from "@/lib/route-code-preload";
import { normalizeAppUiError } from "@/lib/ui-error";
import type { AppUiError } from "@/lib/ui-error-types";
import { cn } from "@/lib/utils";
import { isNonEmptyString } from "@/lib/value-guards";
import packageJson from "../../package.json" with { type: "json" };

const FRONTEND_PACKAGE_VERSION = packageJson.version;

function renderNavLink(link: NavLinkProps, router: RegisteredRouter) {
  const routeId =
    link.to === "/instances/$instanceId" ||
    link.to === "/instances/$instanceId/roles" ||
    link.to === "/instances/$instanceId/databases/$databaseId"
      ? (`${link.to}/` as const)
      : link.to;
  const preloadCode = () =>
    preloadRouteCode(router, router.routesById[routeId]);
  const intent = {
    onFocus: preloadCode,
    onMouseEnter: preloadCode,
    onTouchStart: preloadCode,
    preload: false,
  } as const;
  switch (link.to) {
    case "/instances/$instanceId":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) => buildNavLinkSearch(link, previous)}
          to={link.to}
        />
      );
    case "/instances/$instanceId/activity":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) => buildNavLinkSearch(link, previous)}
          to={link.to}
        />
      );
    case "/instances/$instanceId/configuration":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) => buildNavLinkSearch(link, previous)}
          to={link.to}
        />
      );
    case "/instances/$instanceId/roles":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) =>
            buildCanonicalRolesSearch(previous, {
              currentPage: link.currentPage,
              targetPage: link.targetPage,
            })
          }
          to={link.to}
        />
      );
    case "/instances/$instanceId/databases/$databaseId":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) => buildNavLinkSearch(link, previous)}
          to={link.to}
        />
      );
    case "/instances/$instanceId/databases/$databaseId/extensions":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) => buildNavLinkSearch(link, previous)}
          to={link.to}
        />
      );
    case "/instances/$instanceId/databases/$databaseId/explorer":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) => buildNavLinkSearch(link, previous)}
          to={link.to}
        />
      );
    case "/instances/$instanceId/databases/$databaseId/sql":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) => buildNavLinkSearch(link, previous)}
          to={link.to}
        />
      );
    case "/instances/$instanceId/databases/$databaseId/workbench":
      return (
        <Link
          {...intent}
          params={link.params}
          search={(previous) => buildNavLinkSearch(link, previous)}
          to={link.to}
        />
      );
    default:
      return assertNever(link);
  }
}

function useSidebarFooterState() {
  const {
    data: consoleConfig,
    error: consoleConfigError,
    refetch: refetchConsoleConfig,
  } = useGetConsoleConfigQuery(undefined, {
    ...CONSOLE_CONFIG_STATIC_QUERY_OPTIONS,
    meta: {
      appErrorSurface: "inline",
    },
  });
  const aboutMetadata = resolveQuerylaneAboutMetadata(
    consoleConfig?.buildInfo,
    FRONTEND_PACKAGE_VERSION
  );
  const footerError = consoleConfigError
    ? normalizeAppUiError(consoleConfigError, {
        area: "sidebar-footer",
        source: "query",
      })
    : null;
  return {
    aboutMetadata,
    footerError,
    retryFooter: () => refetchConsoleConfig(),
  };
}
function resolveActivePage({
  search,
  pathname,
  paths,
  viewLevel,
}: {
  search: InstanceLayoutSearch;
  pathname: string;
  paths: SidebarPaths;
  viewLevel: ScopeLevel;
}): NavActiveState {
  const pageParam = resolveRequestedAdminPageForScope(search.page, viewLevel);
  if (pageParam) {
    const blank: NavActiveState = {
      databaseExplorer: false,
      databaseExtensions: false,
      databaseOverview: false,
      databaseSql: false,
      databaseWorkbench: false,
      instanceActivity: false,
      instanceConfiguration: false,
      instanceOverview: false,
      instanceRoles: false,
    };
    const activeKeyMap: Record<AdminPageId, keyof NavActiveState> = {
      "database.explorer": "databaseExplorer",
      "database.extensions": "databaseExtensions",
      "database.overview": "databaseOverview",
      "database.sql": "databaseSql",
      "database.workbench": "databaseWorkbench",
      "instance.activity": "instanceActivity",
      "instance.configuration": "instanceConfiguration",
      "instance.overview": "instanceOverview",
      "instance.roles": "instanceRoles",
    };
    const key = activeKeyMap[pageParam];
    if (key) {
      blank[key] = true;
    }
    return blank;
  }
  return buildNavActiveState({
    pathname,
    paths,
  });
}
function AboutMetadataRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-xs">
        <OverflowTooltip className="block" presentation="truncated">
          {value}
        </OverflowTooltip>
      </dd>
    </>
  );
}
function SidebarFooterContent({
  aboutMetadata,
  footerError,
  isCollapsed,
  onRetryFooter,
}: {
  aboutMetadata: QuerylaneAboutMetadata;
  footerError: AppUiError | null;
  isCollapsed: boolean;
  onRetryFooter: () => Promise<unknown>;
}) {
  const [isAboutDialogOpen, setIsAboutDialogOpen] = useState(false);
  const { toggleSidebar } = useSidebar();
  if (!isCollapsed) {
    return (
      <div className="flex w-full flex-col gap-2">
        {footerError ? (
          <AppInlineError
            className="mx-2"
            error={footerError}
            onRetry={onRetryFooter}
          />
        ) : null}
        <OverflowTooltip
          className="block text-left"
          presentation="sidebar-detail"
        >
          {`Querylane ${aboutMetadata.version}`}
        </OverflowTooltip>
      </div>
    );
  }
  return (
    <Dialog onOpenChange={setIsAboutDialogOpen} open={isAboutDialogOpen}>
      <div className="flex w-full flex-col items-center gap-2">
        {footerError ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="Build metadata error"
                  onClick={toggleSidebar}
                  presentation="warning"
                  size="icon-sm"
                  variant="ghost"
                />
              }
            >
              <TriangleExclamationPoint className="size-4" />
              <span className="sr-only">Build metadata error</span>
            </TooltipTrigger>
            <TooltipContent align="center" side="right">
              Expand menu to inspect build metadata error
            </TooltipContent>
          </Tooltip>
        ) : null}

        <Tooltip>
          <TooltipTrigger render={<div className="flex" />}>
            <SidebarTrigger
              aria-label="Expand menu"
              className="shrink-0"
              presentation="quiet"
            />
          </TooltipTrigger>
          <TooltipContent align="center" side="right">
            Expand menu
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label="About Querylane"
                onClick={() => {
                  setIsAboutDialogOpen(true);
                }}
                presentation="quiet"
                size="icon-sm"
                variant="ghost"
              />
            }
          >
            <InfoIcon className="size-4" />
            <span className="sr-only">About Querylane</span>
          </TooltipTrigger>
          <TooltipContent align="center" side="right">
            About Querylane
          </TooltipContent>
        </Tooltip>
      </div>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>About Querylane</DialogTitle>
          <DialogDescription>
            Version and build metadata for this Querylane instance.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Logo className="size-10 shrink-0 rounded-md" />
            <p className="text-base font-medium">Querylane</p>
          </div>

          <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-2">
            <AboutMetadataRow label="Version" value={aboutMetadata.version} />
            <AboutMetadataRow
              label="Git commit"
              value={aboutMetadata.gitCommit}
            />
            <AboutMetadataRow
              label="Git branch"
              value={aboutMetadata.gitBranch}
            />
            <AboutMetadataRow label="Built at" value={aboutMetadata.builtAt} />
          </dl>
        </div>
      </DialogContent>
    </Dialog>
  );
}
/**
 * Drill-in rail content for the Data Explorer: a "Back to workspace" row on
 * top and a slot the lazily loaded explorer page portals its object browser
 * into. The slot deliberately lives outside SidebarContent — that container
 * scrolls, and the explorer tree brings its own virtualized scroll area.
 */
function ExplorerRailContent({
  backLink,
}: {
  backLink: NavLinkProps | undefined;
}) {
  const router = useRouter();
  const registerSlotTarget = useExplorerSidebarSlotRegistration();
  return (
    <>
      <div className="flex flex-col gap-2 border-b border-sidebar-border p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              disabled={!backLink}
              nativeButton={!backLink}
              role={backLink ? "link" : undefined}
              {...(backLink ? { render: renderNavLink(backLink, router) } : {})}
              variant="subtle"
            >
              <ArrowLeftIcon className="size-4 shrink-0" />
              <span>Back to workspace</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {/* The explorer rail replaces the normal database-scoped nav, so it
            carries its own copy of the database switcher — otherwise switching
            databases is impossible from inside the explorer on lg+. */}
        <SidebarDatabaseSelector />
      </div>
      <div className="flex min-h-0 flex-1 flex-col" ref={registerSlotTarget} />
    </>
  );
}

function renderSidebarNavigationItem({
  item,
  linkProps,
  sectionTitle,
  router,
}: {
  item: NavSection["items"][number];
  linkProps: Partial<Record<NavKey, NavLinkProps>>;
  sectionTitle: string;
  router: RegisteredRouter;
}) {
  const itemLinkProps =
    item.isDisabled === true ? undefined : linkProps[item.key];
  const activeProps =
    item.isActive === undefined ? {} : { isActive: item.isActive };
  const renderProps = itemLinkProps
    ? { render: renderNavLink(itemLinkProps, router) }
    : {};

  // A permission reason is shown in every sidebar state (not only when
  // collapsed): it explains why the item is disabled.
  return (
    <SidebarMenuItem key={item.key}>
      <SidebarMenuButton
        aria-description={item.disabledReason}
        className={
          item.disabledReason === undefined
            ? undefined
            : "cursor-not-allowed aria-disabled:pointer-events-auto"
        }
        disabled={item.isDisabled === true || !itemLinkProps}
        focusableWhenDisabled={item.disabledReason !== undefined}
        nativeButton={!itemLinkProps}
        role={itemLinkProps ? "link" : undefined}
        {...activeProps}
        {...renderProps}
        tooltip={
          item.disabledReason === undefined
            ? `${sectionTitle} ${item.label}`
            : { children: item.disabledReason, hidden: false }
        }
      >
        <span className="flex min-w-0 items-center gap-2 overflow-hidden">
          <item.icon className="size-4 shrink-0" />
          <OverflowTooltip className="block" presentation="truncated">
            {item.label}
          </OverflowTooltip>
        </span>
      </SidebarMenuButton>
      {item.badge === undefined ? null : (
        <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}

// Compact database switcher that heads the "Database" nav section, mirroring
// the design's `DbCtxRow`. On lg+ it replaces the topbar's database
// breadcrumb (which stays lg:hidden for small screens, where this rail is an
// off-canvas drawer): the database is a child of its instance, so its
// selector lives with the database-scoped nav rather than in the global
// topbar.
function SidebarDatabaseSelector() {
  const { databases, navigateToDatabase, queryStates, selectedDatabase } =
    useDb();
  const items = createComboboxItems(databases, {
    getLabel: (database) => database.name,
    getValue: (database) => database.id,
  });
  const databaseError = Boolean(queryStates.databases.error)
    ? normalizeAppUiError(queryStates.databases.error)
    : null;
  return (
    <Combobox
      autoHighlight={true}
      items={items}
      onValueChange={(id) => {
        const database = databases.find((item) => item.id === id);
        if (database) {
          navigateToDatabase(database);
        }
      }}
      value={selectedDatabase?.id ?? null}
    >
      <ComboboxTrigger
        aria-label={
          selectedDatabase
            ? `Database: ${selectedDatabase.name}`
            : "Select database"
        }
        presentation="sidebar"
      >
        <HardDrive
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate font-mono font-medium text-(length:--text-caption)",
            selectedDatabase ? "text-foreground" : "text-sidebar-foreground/75"
          )}
        >
          {selectedDatabase?.name ?? "Select database"}
        </span>
        <ChevronsUpDown
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
      </ComboboxTrigger>
      <ComboboxContent>
        <ComboboxInput
          aria-label="Search databases…"
          placeholder="Search databases…"
        />
        {databaseError ? (
          <AppInlineError className="m-2" error={databaseError} />
        ) : null}
        {queryStates.databases.isPending ? (
          <output className="block p-3 text-sm text-muted-foreground">
            Loading databases…
          </output>
        ) : null}
        <ComboboxEmpty>
          {databaseError || queryStates.databases.isPending
            ? null
            : "No databases found"}
        </ComboboxEmpty>
        <ComboboxList aria-label="Databases">
          {(database: PostgresDatabase) => (
            <ComboboxItem key={database.id} value={database.id}>
              <HardDrive
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="min-w-0 truncate text-sm">
                  {database.name}
                </span>
                {database.owner ? (
                  <span className="min-w-0 truncate text-xs text-muted-foreground">
                    owner {database.owner}
                  </span>
                ) : null}
              </div>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function SidebarNavigationContent({
  linkProps,
  nextStepHint,
  sections,
}: {
  linkProps: Partial<Record<NavKey, NavLinkProps>>;
  nextStepHint: string | null;
  sections: NavSection[];
}) {
  const router = useRouter();
  return (
    <SidebarContent>
      {sections.length === 0 && (
        <div className="flex flex-1 items-center justify-center px-4 group-data-[collapsible=icon]:hidden">
          <p className="text-center text-sm leading-relaxed text-muted-foreground">
            Select an instance to get started
          </p>
        </div>
      )}

      {sections.map((section, sectionIndex) => {
        // The database-scoped section is headed by its own database switcher.
        const isDatabaseSection = section.items.some((item) =>
          item.key.startsWith("database.")
        );
        return (
          <Fragment key={section.title}>
            {sectionIndex > 0 && (
              <SidebarSeparator className="hidden group-data-[collapsible=icon]:block" />
            )}
            <SidebarGroup>
              <SidebarGroupLabel>{section.title}</SidebarGroupLabel>
              {isDatabaseSection ? (
                <div className="pb-1 group-data-[collapsible=icon]:hidden">
                  <SidebarDatabaseSelector />
                </div>
              ) : null}
              <SidebarGroupContent>
                <SidebarMenu>
                  {section.items.map((item) =>
                    renderSidebarNavigationItem({
                      router,
                      item,
                      linkProps,
                      sectionTitle: section.title,
                    })
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </Fragment>
        );
      })}

      {isNonEmptyString(nextStepHint) && sections.length > 0 && (
        <div className="px-5 py-3 group-data-[collapsible=icon]:hidden">
          <p className="text-xs leading-relaxed text-muted-foreground/70">
            {nextStepHint}
          </p>
        </div>
      )}
    </SidebarContent>
  );
}
function SidebarSearchButton() {
  const { openPalette } = useCommandPalette();
  const shortcut = useShortcutHint("mod+k");
  return (
    <Button
      aria-keyshortcuts={shortcut.ariaKeyshortcuts}
      className="h-8 w-full justify-start"
      onClick={openPalette}
      presentation="sidebar-action"
      type="button"
      variant="outline"
    >
      <Search className="size-3.5 shrink-0" />
      <span className="truncate text-(length:--text-caption)">
        Search or jump to…
      </span>
      <span aria-hidden="true" className="ml-auto flex gap-0.5">
        <kbd className="flex size-5 items-center justify-center rounded bg-muted font-mono text-(length:--text-micro)">
          ⌘
        </kbd>
        <kbd className="flex size-5 items-center justify-center rounded bg-muted font-mono text-(length:--text-micro)">
          K
        </kbd>
      </span>
    </Button>
  );
}

function SidebarBrandHeader() {
  const { navigateToInstance, selectedInstance } = useDb();
  return (
    <div className="flex flex-col">
      {/* Brand row matches the topbar height so the logo sits level with the
          topbar content; no divider — the sidebar flows into search + nav. The
          collapse trigger sits next to the wordmark, mirroring the design. */}
      <div className="flex h-12 shrink-0 items-center gap-1 pr-1.5 pl-2">
        <Button
          aria-description="Go to instance overview"
          className="size-auto min-w-0 shrink"
          disabled={!selectedInstance}
          onClick={() => {
            if (selectedInstance) {
              navigateToInstance(selectedInstance);
            }
          }}
          presentation="compact-group"
          type="button"
          variant="ghost"
        >
          <Logo className="size-7 shrink-0" logoStyle="flat" />
          <span className="truncate text-sm font-semibold tracking-tight">
            Querylane
          </span>
        </Button>
        <SidebarTrigger
          aria-label="Collapse sidebar"
          className="ml-auto shrink-0"
          presentation="quiet"
        />
      </div>
      <div className="px-2 pb-2">
        <SidebarSearchButton />
      </div>
    </div>
  );
}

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
    function dismissMobileSidebarAfterNavigation(): (() => void) | undefined {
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
  // Pages outside the current permissions stay visible but disabled, with the
  // reason on hover, so visitors know the feature exists and why it is off.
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
  // The explorer and the SQL workbench swap the nav for an object browser.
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
