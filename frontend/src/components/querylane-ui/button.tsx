import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { Button as BaseButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const buttonPresentations = cva("", {
  variants: {
    presentation: {
      "plan-map-node":
        "h-auto flex-col items-stretch justify-start gap-0 overflow-hidden rounded-lg border border-border bg-card p-0 text-left font-normal whitespace-normal shadow-sm hover:bg-accent aria-pressed:border-chart-4 aria-pressed:ring-2 aria-pressed:ring-chart-4/15",
      "plan-work":
        "h-6 w-full justify-start gap-2 rounded-sm p-0 hover:bg-transparent",
      warning: "text-warning-600 hover:text-warning-700",
      quiet: "text-muted-foreground hover:text-foreground",
      "sidebar-action":
        "gap-2 border-border bg-background px-2.5 font-normal text-muted-foreground shadow-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      "compact-group": "gap-2 rounded-sm px-1.5 py-1",
      clear: "p-0 text-muted-foreground hover:text-foreground",
      micro: "px-1.5 text-xs",
      "tree-disclosure":
        "gap-2 px-2 py-0 font-normal text-muted-foreground hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:text-foreground dark:hover:bg-transparent",
      unpadded: "p-0",
      muted: "text-muted-foreground",
      "icon-label": "gap-2",
      segmented: "rounded-none border-0",
      "grant-group":
        "gap-2 rounded-sm px-1.5 py-1 font-normal hover:bg-foreground/3",
      "grant-count": "px-2 text-xs font-normal text-muted-foreground",
      "grant-entity":
        "gap-3 rounded-sm px-1 py-1.5 font-normal hover:bg-foreground/3",
      "grant-more":
        "px-1.5 pt-1.5 pb-1 text-xs font-normal text-muted-foreground underline-offset-2 hover:text-foreground hover:underline",
      "grant-object":
        "gap-2.5 rounded-none px-1 py-2.5 font-normal hover:bg-foreground/2",
      "grant-overview":
        "gap-3.5 rounded-none border-0 border-border px-4 py-3.5 font-normal not-first:border-t hover:bg-foreground/3",
      "onboarding-primary":
        "rounded-lg bg-white px-4 text-sm font-medium text-onboarding-ink hover:bg-white/90",
      "onboarding-secondary":
        "rounded-lg border-white/10 px-4 text-sm text-white/78 hover:bg-white/4 hover:text-white",
      "preview-toolbar": "px-1.5 text-muted-foreground",
      recovery: "px-2 py-1 text-xs",
      compact: "px-2 text-xs",
      "onboarding-command":
        "gap-3 rounded-xl border border-white/10 bg-white/4 px-4 py-3 font-mono text-xs font-normal text-white/88 transition-colors hover:bg-white/7",
      "onboarding-action":
        "rounded-lg border border-white/10 bg-white/4 px-4 text-sm font-medium text-white hover:bg-white/7",
      "onboarding-cancel":
        "rounded-lg border-white/10 px-4 text-sm text-white/68 hover:bg-white/4 hover:text-white disabled:text-white/25",
      "onboarding-finish":
        "rounded-lg bg-white px-4 text-sm font-medium text-onboarding-ink hover:bg-white/90 disabled:bg-white/18 disabled:text-white/38",
      devtools: "opacity-60 hover:opacity-100",
      "expand-cell": "rdg-expand-button text-muted-foreground",
      "onboarding-back":
        "rounded-lg border-white/10 px-4 text-sm text-white/78 hover:bg-white/4 hover:text-white disabled:text-white/30",
      "onboarding-copy":
        "rounded-lg border-white/10 px-3 text-xs text-white/68 hover:bg-white/6 hover:text-white",
      "onboarding-download":
        "rounded-lg border-white/10 px-3 text-xs text-white/78 hover:bg-white/5 hover:text-white",
      reference:
        "rounded-none p-0 font-medium text-inherit underline decoration-dotted underline-offset-2",
      ownership:
        "gap-1 rounded-full border-warning-500/30 px-2 text-xs font-normal text-warning-600 lowercase hover:bg-warning-500/10 dark:text-warning-400",
      "filter-rule": "px-0 font-mono text-xs",
      extension: "p-0 font-mono text-sm font-medium hover:bg-transparent",
      "preview-mode": "px-1.5 font-medium tracking-wide uppercase",
      privilege: "rounded-full px-2 font-mono text-xs tracking-section",
      "privilege-count":
        "gap-1 px-1.5 text-xs font-normal text-muted-foreground",
      query: "p-0 font-normal hover:bg-transparent",
      "overview-tab": "gap-1.5 rounded-none px-6 py-3 font-normal",
      /** Overview card footer action, pinned flush to the card's bottom edge. */
      "overview-footer":
        "mt-auto -mb-(--card-spacing) h-10 w-full justify-between rounded-none border-0 border-t border-border px-(--card-spacing) font-normal text-(length:--text-caption) text-muted-foreground hover:text-foreground",
      /** A clickable list row inside an overview card. */
      "overview-row":
        "-mx-2 h-auto w-[calc(100%+1rem)] flex-col items-stretch gap-1.5 rounded-lg p-2 text-left font-normal whitespace-normal",
      "resource-row":
        "gap-2 px-2 py-0 font-normal text-(length:--text-caption) hover:bg-accent/60 data-[selected=true]:bg-accent data-[selected=true]:hover:bg-accent @max-[14rem]/object-browser:gap-1.5",
      "tree-row":
        "gap-2 px-2 py-0 font-normal text-muted-foreground data-[active=true]:text-foreground",
      "access-node":
        "rounded-lg border bg-background px-3 shadow-xs hover:bg-accent data-[dimmed=true]:opacity-30 data-[selected=true]:border-primary data-[selected=true]:ring-2 data-[selected=true]:ring-primary/30",
      "onboarding-method":
        "gap-3 rounded-xl border border-white/10 bg-white/3 px-3.5 py-3 whitespace-normal transition-all duration-150 hover:border-white/18 hover:bg-white/5 data-[selected=true]:border-info-400 data-[selected=true]:bg-info-500/8 data-[selected=true]:ring-1 data-[selected=true]:ring-info-400/20 data-[selected=true]:hover:border-info-400 data-[selected=true]:hover:bg-info-500/8",
      "schema-node":
        "gap-0 rounded-xl border bg-card p-0 font-normal text-foreground shadow-sm hover:bg-card data-[selected=true]:ring-2",
      "reference-cell": "min-h-6 min-w-6 p-0 font-mono text-xs",
      "access-summary-active":
        "gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5 transition-colors hover:bg-muted/60",
      "sql-tab":
        "gap-1.5 rounded-none py-1.5 pr-1 pl-3 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:ring-inset aria-selected:font-medium aria-selected:text-foreground",
      "sql-tab-close":
        "text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 group-data-[active=true]:opacity-100",
      "sql-list-row": "gap-1 rounded-md px-3 py-2",
      "sql-plan-node": "px-0 py-1.5 font-normal hover:bg-transparent",
      // A filled button that leads a ButtonGroup: registry buttons carry a
      // transparent 1px border with a padding-box background, so at the
      // join the page shows through as a white line. Drop that edge.
      "group-lead": "border-r-0",
      "sql-relation-row":
        "gap-2 px-1.5 py-0 font-normal text-(length:--text-caption) hover:bg-accent/60",
      "sql-row-delete":
        "text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100",
      "access-summary-inactive":
        "gap-3 rounded-lg border border-dashed border-border/50 px-3 py-2.5 transition-colors hover:bg-muted/60",
    },
    graphTone: {
      "chart-1": "data-[selected=true]:ring-chart-1/25",
      "chart-2": "data-[selected=true]:ring-chart-2/25",
      "chart-4": "data-[selected=true]:ring-chart-4/25",
      "chart-5": "data-[selected=true]:ring-chart-5/25",
      success: "data-[selected=true]:ring-success/25",
    },
  },
});

function Button({
  graphTone,
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseButton> &
  VariantProps<typeof buttonPresentations>) {
  return (
    <BaseButton
      className={cn(
        buttonPresentations({ presentation, graphTone }),
        className
      )}
      {...props}
    />
  );
}

export { Button };
