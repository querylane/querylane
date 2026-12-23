import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Empty as BaseEmpty,
  EmptyContent as BaseEmptyContent,
  EmptyDescription as BaseEmptyDescription,
  EmptyHeader as BaseEmptyHeader,
  EmptyMedia as BaseEmptyMedia,
  EmptyTitle as BaseEmptyTitle,
} from "@/components/ui/content/empty";

const emptyPresentations = cva("", {
  variants: {
    presentation: {
      borderless: "border-0 p-0",
      compact: "border-0 p-4",
      page: "border border-border bg-card",
      panel: "rounded-xl border border-border bg-card px-6 py-10",
      "panel-compact": "rounded-md border border-border bg-card px-4 py-6",
      "panel-dashed":
        "rounded-md border border-dashed border-border bg-card px-6 py-10",
      search: "rounded-md border-0 px-4 py-8",
      "search-compact": "rounded-md border-0 px-4 py-3.5",
      "search-header": "rounded-md border-0 px-4 py-6",
      "search-bordered": "rounded-md border px-4 py-8",
      "search-rounded": "rounded-lg border px-4 py-8",
      chart: "border-0 bg-transparent",
    },
  },
});

const Empty = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseEmpty> &
  VariantProps<typeof emptyPresentations>) => (
  <BaseEmpty
    className={cn(emptyPresentations({ presentation }), className)}
    {...props}
  />
);

const emptyTitlePresentations = cva("", {
  variants: {
    presentation: {
      compact: "text-sm",
    },
  },
});

const EmptyTitle = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseEmptyTitle> &
  VariantProps<typeof emptyTitlePresentations>) => (
  <BaseEmptyTitle
    className={cn(emptyTitlePresentations({ presentation }), className)}
    {...props}
  />
);

const EmptyContent = ({
  width,
  className,
  ...props
}: ComponentProps<typeof BaseEmptyContent> & {
  width?: "default" | "wide";
}) => (
  <BaseEmptyContent
    className={cn(
      width && (width === "wide" ? "max-w-[520px]" : "max-w-md"),
      className
    )}
    {...props}
  />
);

const EmptyDescription = (
  props: ComponentProps<typeof BaseEmptyDescription>
) => <BaseEmptyDescription {...props} />;

const EmptyHeader = ({
  width,
  className,
  ...props
}: ComponentProps<typeof BaseEmptyHeader> & { width?: "default" | "wide" }) => (
  <BaseEmptyHeader
    className={cn(
      width && (width === "wide" ? "max-w-[520px]" : "max-w-md"),
      className
    )}
    {...props}
  />
);

const EmptyMedia = (props: ComponentProps<typeof BaseEmptyMedia>) => (
  <BaseEmptyMedia {...props} />
);

export {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
};
