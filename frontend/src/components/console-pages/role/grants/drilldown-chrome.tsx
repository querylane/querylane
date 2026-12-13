"use client";

import { ChevronLeft, KeyRound } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { CountPill } from "@/components/console-pages/role/grants/role-grants-pills";
import { Button } from "@/components/querylane-ui/buttons/button";
import { EmptyStatePanel } from "@/components/section-feedback/empty-state-panel";
import { cn } from "@/lib/utils";

function BackBar({ onBack }: { onBack: () => void }) {
  return (
    <Button
      className="-ml-1 h-7 self-start"
      onClick={onBack}
      presentation="privilege-count"
      size="sm"
      type="button"
      variant="ghost"
    >
      <ChevronLeft className="size-3.5" />
      Grants
    </Button>
  );
}

function ContentHead({
  children,
  count,
  countUnit,
  icon: Icon,
  iconClassName,
  partial = false,
  title,
}: {
  children?: ReactNode;
  count?: number | undefined;
  countUnit?: string;
  icon: ComponentType<{ className?: string }>;
  iconClassName?: string;
  partial?: boolean;
  title: string;
}) {
  return (
    <div className="flex flex-col gap-1.5 pb-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <Icon className={cn("size-4 text-muted-foreground", iconClassName)} />
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {children}
        {count === undefined ? null : (
          <CountPill partial={partial} unit={countUnit} value={count} />
        )}
      </div>
    </div>
  );
}

function GrantsEmptyState({
  children,
  title,
}: {
  children: ReactNode;
  title?: string | undefined;
}) {
  return (
    <EmptyStatePanel
      className="min-h-36"
      contentWidth="wide"
      description={children}
      icon={KeyRound}
      presentation="panel-dashed"
      title={title}
    />
  );
}

export { BackBar, ContentHead, GrantsEmptyState };
