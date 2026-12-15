"use client";

import { cn } from "cn";
import { ChevronLeft, KeyRound } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { CountPill } from "@/components/console-pages/role/grants/role-grants-pills";
import { EmptyStatePanel } from "@/components/section-feedback/empty-state-panel";
import { Button } from "@/components/ui/querylane/buttons/button";

const BackBar = ({ onBack }: { onBack: () => void }) => (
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

const ContentHead = ({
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
}) => (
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

const GrantsEmptyState = ({
  children,
  title,
}: {
  children: ReactNode;
  title?: string | undefined;
}) => (
  <EmptyStatePanel
    className="min-h-36"
    contentWidth="wide"
    description={children}
    icon={KeyRound}
    presentation="panel-dashed"
    title={title}
  />
);

export { BackBar, ContentHead, GrantsEmptyState };
