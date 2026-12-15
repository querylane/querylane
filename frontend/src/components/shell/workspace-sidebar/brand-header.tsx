"use client";

import { useShortcutHint } from "@ui-sdk/react/shortcuts";
import { Search } from "lucide-react";
import { Logo } from "@/components/shell/brand-logo";
import { useCommandPalette } from "@/components/shell/command-palette/context";
import { Button } from "@/components/ui/querylane/buttons/button";
import { SidebarTrigger } from "@/components/ui/querylane/sidebar/controls";
import { useDb } from "@/lib/database/context-state";

const SidebarSearchButton = () => {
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
};

export const SidebarBrandHeader = () => {
  const { navigateToInstance, selectedInstance } = useDb();

  const goToOverview = () => {
    if (selectedInstance) {
      navigateToInstance(selectedInstance);
    }
  };

  return (
    <div className="flex flex-col">
      <div className="flex h-12 shrink-0 items-center gap-1 pr-1.5 pl-2">
        <Button
          aria-description="Go to instance overview"
          className="size-auto min-w-0 shrink"
          disabled={!selectedInstance}
          onClick={goToOverview}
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
};
