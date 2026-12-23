"use client";

import type { RegisteredRouter } from "@tanstack/react-router";
import { useRouter } from "@tanstack/react-router";
import { Fragment } from "react";
import { SidebarDatabaseSelector } from "@/components/shell/workspace-sidebar/database-selector";
import type { NavLinkProps } from "@/components/shell/workspace-sidebar/navigation";
import type {
  NavKey,
  NavSection,
} from "@/components/shell/workspace-sidebar/navigation-items";
import { renderNavLink } from "@/components/shell/workspace-sidebar/render-nav-link";
import { OverflowTooltip } from "@/components/ui/querylane/overlays/overflow-tooltip";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
} from "@/components/ui/querylane/sidebar/group";
import {
  SidebarContent,
  SidebarSeparator,
} from "@/components/ui/querylane/sidebar/layout";
import {
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/querylane/sidebar/menu";
import { isNonEmptyString } from "@/lib/value-guards";

const renderSidebarNavigationItem = ({
  item,
  linkProps,
  sectionTitle,
  router,
}: {
  item: NavSection["items"][number];
  linkProps: Partial<Record<NavKey, NavLinkProps>>;
  sectionTitle: string;
  router: RegisteredRouter;
}) => {
  const itemLinkProps =
    item.isDisabled === true ? undefined : linkProps[item.key];

  const activeProps =
    item.isActive === undefined ? {} : { isActive: item.isActive };

  const renderProps = itemLinkProps
    ? { render: renderNavLink(itemLinkProps, router) }
    : {};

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
};

export const SidebarNavigationContent = ({
  linkProps,
  nextStepHint,
  sections,
}: {
  linkProps: Partial<Record<NavKey, NavLinkProps>>;
  nextStepHint: string | null;
  sections: NavSection[];
}) => {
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
};
