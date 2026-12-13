import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  Tabs as BaseTabs,
  TabsContent as BaseTabsContent,
  TabsList as BaseTabsList,
  TabsTrigger as BaseTabsTrigger,
} from "@/components/ui/layout/tabs";
import { cn } from "@/lib/utils";

const tabsPresentations = cva("", {
  variants: {
    presentation: {
      flush: "gap-0",
    },
  },
});

function Tabs({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTabs> & VariantProps<typeof tabsPresentations>) {
  return (
    <BaseTabs
      className={cn(tabsPresentations({ presentation }), className)}
      {...props}
    />
  );
}

const tabsContentPresentations = cva("", {
  variants: {
    presentation: {
      inspector: "p-3 sm:p-4",
      "onboarding-form": "space-y-4 pt-1",
      onboarding: "pt-1",
      metrics: "pb-6",
      overview: "pt-1",
      "object-fill": "min-h-0 flex-1 overflow-y-auto",
      "object-padded": "min-h-0 flex-1 overflow-y-auto p-4 sm:p-6",
    },
  },
});

function TabsContent({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTabsContent> &
  VariantProps<typeof tabsContentPresentations>) {
  return (
    <BaseTabsContent
      className={cn(tabsContentPresentations({ presentation }), className)}
      {...props}
    />
  );
}

const tabsListPresentations = cva("", {
  variants: {
    presentation: {
      flush: "gap-0 p-0",
      "sql-results": "bg-transparent p-0",
      "sql-workbench": "h-full justify-start rounded-none bg-transparent p-0",
      metrics:
        "divide-y divide-border rounded-none border-b border-border bg-transparent p-0 sm:divide-y-0",
      overview: "gap-2 bg-transparent p-0",
    },
  },
});

function TabsList({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTabsList> &
  VariantProps<typeof tabsListPresentations>) {
  return (
    <BaseTabsList
      className={cn(tabsListPresentations({ presentation }), className)}
      {...props}
    />
  );
}

const tabsTriggerPresentations = cva("", {
  variants: {
    presentation: {
      inspector: "px-3",
      truncated: "truncate",
      "sql-workbench":
        "h-auto max-w-56 flex-none gap-1.5 rounded-none border-0 border-r border-border px-3 py-2 text-xs data-selected:bg-background group-data-[variant=default]/tabs-list:data-selected:shadow-none dark:data-selected:bg-background",
      "sql-compact": "gap-1.5 px-2.5 text-xs",
      "sql-plan-mode": "px-2 text-xs",
      "overview-metric":
        "flex-col items-start justify-start gap-1 rounded-xl border border-transparent px-3 py-2.5 text-left hover:bg-muted/50 data-active:border-border data-active:bg-card data-active:shadow-xs dark:data-active:border-border dark:data-active:bg-card",
      metric:
        "gap-1.5 rounded-none border-0 px-4 py-3 before:bg-primary before:opacity-0 hover:bg-muted/50 data-selected:bg-transparent group-data-[variant=default]/tabs-list:data-selected:shadow-none data-selected:before:opacity-100 dark:data-selected:bg-transparent",
    },
  },
});

function TabsTrigger({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTabsTrigger> &
  VariantProps<typeof tabsTriggerPresentations>) {
  return (
    <BaseTabsTrigger
      className={cn(tabsTriggerPresentations({ presentation }), className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
