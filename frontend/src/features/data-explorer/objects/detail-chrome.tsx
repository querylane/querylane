import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/querylane/content/badge";
import { TabsList, TabsTrigger } from "@/components/ui/querylane/layout/tabs";
import { isNonEmptyString } from "@/lib/value-guards";

const ObjectDetailHeader = ({
  actions,
  icon: Icon,
  iconClassName,
  stats,
  subtitle,
  title,
  titleAriaLabel,
  titlePrefix,
}: {
  actions?: ReactNode;
  icon: LucideIcon;
  iconClassName: string;
  stats?: ReactNode;
  subtitle?: ReactNode;
  title: ReactNode;
  titleAriaLabel?: string | undefined;
  titlePrefix?: string | undefined;
}) => {
  const hasSubtitle = Boolean(subtitle);
  const showDetails = Boolean(stats) || Boolean(actions);

  return (
    <header className="flex shrink-0 flex-wrap items-end justify-between gap-x-5 gap-y-2 border-b px-4 pt-3.5 pb-2.5 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            iconClassName
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
        </div>
        <div className="min-w-0">
          <h1
            aria-label={titleAriaLabel}
            className="truncate font-mono text-lg leading-tight font-semibold"
            title={titleAriaLabel}
          >
            {isNonEmptyString(titlePrefix) ? (
              <span className="text-muted-foreground">{titlePrefix}</span>
            ) : null}
            {title}
          </h1>
          {hasSubtitle ? (
            <p className="truncate font-mono text-xs text-muted-foreground">
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>
      {showDetails ? (
        <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-5">
          {stats}
          {actions}
        </div>
      ) : null}
    </header>
  );
};

const ObjectDetailTabsBar = ({ children }: { children: ReactNode }) => (
  <div className="shrink-0 overflow-x-auto">
    <div className="min-w-max border-b px-3 sm:px-4">
      <TabsList
        className="-mb-px h-9 min-w-max"
        presentation="flush"
        variant="line"
      >
        {children}
      </TabsList>
    </div>
  </div>
);

const ObjectDetailTabTrigger = ({
  count,
  label,
  onIntent,
  value,
}: {
  count?: number | undefined;
  label: string;
  onIntent?: () => void;
  value: string;
}) => (
  <TabsTrigger
    className="h-full flex-none group-data-horizontal/tabs:after:bottom-0"
    onFocus={onIntent}
    onMouseEnter={onIntent}
    onTouchStart={onIntent}
    presentation="inspector"
    value={value}
  >
    <span>{label}</span>
    {count === undefined ? null : (
      <Badge
        className="h-5 min-w-5"
        presentation="object-kind"
        variant="secondary"
      >
        {count.toLocaleString()}
      </Badge>
    )}
  </TabsTrigger>
);

export { ObjectDetailHeader, ObjectDetailTabsBar, ObjectDetailTabTrigger };
