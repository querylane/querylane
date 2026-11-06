"use client";

import { AlertTriangle, Bookmark, LoaderCircle, Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/querylane-ui/button";
import { TabsList, TabsTrigger } from "@/components/querylane-ui/tabs";
import type {
  SqlPersistenceWarning,
  SqlTab,
} from "@/features/sql-workbench/sql-workbench-store";
import { isNonEmptyString } from "@/lib/value-guards";

function TabIcon({ isRunning, tab }: { isRunning: boolean; tab: SqlTab }) {
  if (isRunning) {
    return (
      <LoaderCircle
        aria-label="Running"
        className="size-3 shrink-0 motion-safe:animate-spin"
      />
    );
  }
  if (isNonEmptyString(tab.savedQueryId)) {
    return (
      <Bookmark
        aria-label="Saved query"
        className="size-3 shrink-0 text-muted-foreground"
      />
    );
  }
  return null;
}

function SqlTabStrip({
  activeTabId,
  onAdd,
  onClose,
  persistenceWarning,
  runningTabIds,
  tabs,
}: {
  activeTabId: string;
  onAdd: () => void;
  onClose: (tabId: string) => void;
  persistenceWarning?: SqlPersistenceWarning | null | undefined;
  runningTabIds: ReadonlySet<string>;
  tabs: SqlTab[];
}) {
  const activeTabRef = useRef<HTMLButtonElement>(null);
  const focusRequestedRef = useRef(false);
  useEffect(
    function focusTabAfterCollectionChange() {
      if (
        focusRequestedRef.current &&
        activeTabRef.current?.dataset["tabId"] === activeTabId
      ) {
        activeTabRef.current?.focus();
        focusRequestedRef.current = false;
      }
    },
    [activeTabId]
  );
  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  return (
    <div className="flex min-h-9 items-stretch border-b border-border bg-muted/40">
      <div className="min-w-0 flex-1 overflow-x-auto">
        <TabsList aria-label="Query tabs" presentation="sql-workbench">
          {tabs.map((tab) => (
            <TabsTrigger
              data-tab-id={tab.id}
              key={tab.id}
              presentation="sql-workbench"
              ref={tab.id === activeTabId ? activeTabRef : undefined}
              value={tab.id}
            >
              <TabIcon isRunning={runningTabIds.has(tab.id)} tab={tab} />
              <span className="truncate">{tab.title}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <div className="flex shrink-0 items-center gap-1 px-1">
        {persistenceWarning ? (
          <output
            aria-label={persistenceWarning.description}
            className="mr-1 inline-flex items-center gap-1 rounded-sm border border-destructive/40 bg-background px-2 py-0.5 text-xs font-medium text-destructive"
            title={persistenceWarning.description}
          >
            <AlertTriangle aria-hidden="true" className="size-3 shrink-0" />
            <span>In memory only</span>
          </output>
        ) : null}
        {activeTab ? (
          <Button
            aria-label={`Close ${activeTab.title}`}
            onClick={() => {
              focusRequestedRef.current = true;
              onClose(activeTabId);
            }}
            presentation="muted"
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-3.5" />
          </Button>
        ) : null}
        <Button
          aria-label="New query tab"
          className="my-auto ml-1 size-7"
          onClick={() => {
            focusRequestedRef.current = true;
            onAdd();
          }}
          presentation="muted"
          size="icon-xs"
          type="button"
          variant="ghost"
        >
          <Plus aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

export { SqlTabStrip };
