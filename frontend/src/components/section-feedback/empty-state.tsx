import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/querylane/content/empty";

interface EmptyStateProps {
  action?: ReactElement;
  className?: string;
  description: string;
  icon: LucideIcon;
  presentation?: "page" | "chart";
  title: string;
}

export const EmptyState = ({
  icon: Icon,
  title,
  description,
  action,
  className,
  presentation = "page",
}: EmptyStateProps) => (
  <Empty
    className={cn("min-h-64", className)}
    data-querylane-slot="app-empty-state"
    presentation={presentation}
  >
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <Icon />
      </EmptyMedia>
      <h2 className="text-lg font-medium tracking-tight">{title}</h2>
      <EmptyDescription>{description}</EmptyDescription>
    </EmptyHeader>
    {action ? <EmptyContent>{action}</EmptyContent> : null}
  </Empty>
);
