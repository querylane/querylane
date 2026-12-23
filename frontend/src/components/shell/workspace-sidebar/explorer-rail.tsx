"use client";

import { useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { SidebarDatabaseSelector } from "@/components/shell/workspace-sidebar/database-selector";
import type { NavLinkProps } from "@/components/shell/workspace-sidebar/navigation";
import { renderNavLink } from "@/components/shell/workspace-sidebar/render-nav-link";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/querylane/sidebar/menu";
import { useExplorerSidebarSlotRegistration } from "@/lib/explorer/sidebar-context";

export const ExplorerRailContent = ({
  backLink,
}: {
  backLink: NavLinkProps | undefined;
}) => {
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

        <SidebarDatabaseSelector />
      </div>
      <div className="flex min-h-0 flex-1 flex-col" ref={registerSlotTarget} />
    </>
  );
};
