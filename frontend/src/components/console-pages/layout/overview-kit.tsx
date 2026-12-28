import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Card } from "@/components/ui/querylane/content/card/card";

const OverviewCard = ({
  className,
  density = "default",
  ...props
}: Omit<ComponentProps<typeof Card>, "presentation" | "size"> & {
  density?: "default" | "tight";
}) => (
  <Card
    className={className}
    presentation={density === "tight" ? "overview-tight" : "overview"}
    size="sm"
    {...props}
  />
);

const OverviewCardHeader = ({
  action,
  icon: Icon,
  meta,
  title,
}: {
  action?: ReactNode;
  icon: LucideIcon;
  meta?: ReactNode;
  title: ReactNode;
}) => (
  <div className="flex min-h-6 items-center gap-2 px-(--card-spacing)">
    <Icon
      aria-hidden="true"
      className="size-4 shrink-0 text-muted-foreground"
    />
    <h2 className="min-w-0 truncate text-sm font-medium tracking-tight text-foreground">
      {title}
    </h2>
    {meta === undefined || meta === null ? null : (
      <span className="ml-auto shrink-0 text-(length:--text-caption) text-muted-foreground tabular-nums">
        {meta}
      </span>
    )}
    {action === undefined || action === null ? null : (
      <div
        className={cn(
          "flex shrink-0 items-center gap-2",
          meta === undefined || meta === null ? "ml-auto" : null
        )}
      >
        {action}
      </div>
    )}
  </div>
);

const OverviewCardBody = ({ className, ...props }: ComponentProps<"div">) => (
  <div className={cn("min-w-0 px-(--card-spacing)", className)} {...props} />
);

const OverviewFooterLinkContent = ({
  children,
  meta,
}: {
  children: ReactNode;
  meta?: ReactNode;
}) => (
  <>
    <span className="font-medium text-foreground">{children}</span>
    <span className="flex items-center gap-2">
      {meta}
      <ChevronRight
        aria-hidden="true"
        className="size-4 transition-transform group-hover/footer:translate-x-0.5"
      />
    </span>
  </>
);

export {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
  OverviewFooterLinkContent,
};
