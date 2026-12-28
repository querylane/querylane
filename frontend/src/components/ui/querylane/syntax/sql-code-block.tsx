"use client";

import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import { lazy, Suspense } from "react";
import { CopyIconButton } from "@/components/ui/buttons/copy-icon-button";

const sqlCodeBlockPresentations = cva("", {
  variants: {
    presentation: {
      definition:
        "rounded-none rounded-b-xl border-0 bg-muted/30 p-4 pr-10 text-(length:--text-xs)",
      compact: "text-xs",
    },
  },
});

const sqlCodeBlockVariants = cva("max-w-full min-w-0 font-mono", {
  variants: {
    variant: {
      block:
        "rounded-md border bg-muted/40 p-3 text-xs leading-relaxed text-foreground",
      compact:
        "overflow-x-auto rounded-md border-0 bg-muted/55 px-3 py-2 text-xs leading-relaxed wrap-break-word whitespace-pre-wrap text-foreground",
      inline: ["truncate text-(length:--text-xs)", "leading-normal"],
    },
    copyable: { true: "", false: "" },
    wrap: { true: "", false: "" },
  },
  compoundVariants: [
    {
      variant: "block",
      wrap: true,
      className: "overflow-x-hidden wrap-break-word whitespace-pre-wrap",
    },
    { variant: "block", wrap: false, className: "overflow-x-auto" },
    { variant: "block", wrap: true, copyable: true, className: "pr-14" },
    { variant: "block", wrap: false, copyable: true, className: "pr-10" },
    { variant: "compact", copyable: true, className: "pr-10" },
  ],
});

type SqlCodeBlockProps = {
  className?: string;
  copyButtonClassName?: string;
  copyable?: boolean;
  sql: string;
  variant?: "block" | "compact" | "inline";
  wrap?: boolean;
} & VariantProps<typeof sqlCodeBlockPresentations>;

const HighlightedSql = lazy(async () => {
  const { SqlSyntaxHighlight: Highlight } = await import("./sql-content");

  return { default: Highlight };
});

const trackSqlScrollFocus = (element: HTMLPreElement) => {
  const syncScrollFocus = () => {
    const { overflowX } = getComputedStyle(element);

    element.tabIndex =
      (overflowX === "auto" || overflowX === "scroll") &&
      element.scrollWidth > element.clientWidth
        ? 0
        : -1;
  };

  syncScrollFocus();

  const resizeObserver =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(syncScrollFocus);

  resizeObserver?.observe(element);

  const mutationObserver = new MutationObserver(syncScrollFocus);

  mutationObserver.observe(element, {
    attributeFilter: ["class"],
    childList: true,
    characterData: true,
    subtree: true,
  });

  document.fonts?.addEventListener("loadingdone", syncScrollFocus);

  return () => {
    resizeObserver?.disconnect();

    mutationObserver.disconnect();

    document.fonts?.removeEventListener("loadingdone", syncScrollFocus);
  };
};

const observeSqlScrollFocus = (element: HTMLPreElement | null) =>
  element === null ? undefined : trackSqlScrollFocus(element);

/** Keep SQL readable and copyable while the syntax highlighter loads. */
export const SqlSyntaxHighlight = ({ sql }: { sql: string }) => (
  <Suspense fallback={<code data-language="sql">{sql}</code>}>
    <HighlightedSql sql={sql} />
  </Suspense>
);

export const SqlCodeBlock = ({
  className,
  presentation,
  copyButtonClassName,
  copyable = true,
  sql: sqlText,
  variant = "block",
  wrap = false,
}: SqlCodeBlockProps) => {
  const inline = variant === "inline";

  return (
    <div className={cn("relative max-w-full min-w-0", inline && "w-full")}>
      <pre
        className={cn(
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
          sqlCodeBlockVariants({ variant, wrap, copyable }),
          sqlCodeBlockPresentations({ presentation }),
          className
        )}
        ref={observeSqlScrollFocus}
        tabIndex={-1}
      >
        <SqlSyntaxHighlight sql={sqlText} />
      </pre>
      {copyable ? (
        <CopyIconButton
          ariaLabel="Copy SQL"
          className={cn("absolute top-2 right-2", copyButtonClassName)}
          value={sqlText}
        />
      ) : null}
    </div>
  );
};
