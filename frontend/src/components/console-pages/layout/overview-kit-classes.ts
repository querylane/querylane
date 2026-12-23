type DeltaPolarity = "higher-is-better" | "lower-is-better" | "neutral";

type StatusTone = "error" | "muted" | "ok" | "warning";

/** Class for a card's bottom call-to-action link (pinned to the card edge). */
const OVERVIEW_FOOTER_LINK_CLASS =
  "group/footer -mb-(--card-spacing) mt-auto flex h-10 items-center justify-between gap-3 border-t border-border px-(--card-spacing) text-(length:--text-caption) text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:relative focus-visible:z-10 focus-visible:bg-muted/50 focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset";

export type { DeltaPolarity, StatusTone };

export { OVERVIEW_FOOTER_LINK_CLASS };
