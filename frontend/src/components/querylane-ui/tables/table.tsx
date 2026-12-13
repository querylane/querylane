import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  Table as BaseTable,
  TableBody as BaseTableBody,
  TableCaption as BaseTableCaption,
  TableFooter as BaseTableFooter,
  TableHeader as BaseTableHeader,
} from "@/components/ui/tables/table";
import { cn } from "@/lib/utils";

const tableFooterPresentations = cva("", {
  variants: {
    presentation: {
      transparent: "bg-transparent",
    },
  },
});

function TableFooter({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTableFooter> &
  VariantProps<typeof tableFooterPresentations>) {
  return (
    <BaseTableFooter
      className={cn(tableFooterPresentations({ presentation }), className)}
      {...props}
    />
  );
}

const tablePresentations = cva("", {
  variants: {
    presentation: {
      compact: "text-xs",
    },
  },
});

function Table({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTable> & VariantProps<typeof tablePresentations>) {
  return (
    <BaseTable
      className={cn(tablePresentations({ presentation }), className)}
      {...props}
    />
  );
}

function TableBody(props: ComponentProps<typeof BaseTableBody>) {
  return <BaseTableBody {...props} />;
}

function TableCaption(props: ComponentProps<typeof BaseTableCaption>) {
  return <BaseTableCaption {...props} />;
}

function TableHeader(props: ComponentProps<typeof BaseTableHeader>) {
  return <BaseTableHeader {...props} />;
}

export { Table, TableBody, TableCaption, TableFooter, TableHeader };
