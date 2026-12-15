"use client";

import { InfoIcon, TriangleExclamationPoint } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/shell/brand-logo";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { Dialog, DialogContent } from "@/components/ui/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlays/dialog/layout";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { Button } from "@/components/ui/querylane/buttons/button";
import { OverflowTooltip } from "@/components/ui/querylane/overlays/overflow-tooltip";
import { useSidebar } from "@/components/ui/querylane/sidebar/context";
import { SidebarTrigger } from "@/components/ui/querylane/sidebar/controls";
import type { QuerylaneAboutMetadata } from "@/lib/app-metadata";
import type { AppUiError } from "@/lib/errors/types";

const AboutMetadataRow = ({
  label,
  value,
}: {
  label: string;
  value: string;
}) => (
  <>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="font-mono text-xs">
      <OverflowTooltip className="block" presentation="truncated">
        {value}
      </OverflowTooltip>
    </dd>
  </>
);

export const SidebarFooterContent = ({
  aboutMetadata,
  footerError,
  isCollapsed,
  onRetryFooter,
}: {
  aboutMetadata: QuerylaneAboutMetadata;
  footerError: AppUiError | null;
  isCollapsed: boolean;
  onRetryFooter: () => Promise<unknown>;
}) => {
  const [isAboutDialogOpen, setIsAboutDialogOpen] = useState(false);
  const { toggleSidebar } = useSidebar();

  const openAboutDialog = () => {
    setIsAboutDialogOpen(true);
  };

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
                onClick={openAboutDialog}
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
};
