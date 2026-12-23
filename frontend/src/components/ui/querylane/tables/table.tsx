import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Table as BaseTable,
  TableBody as BaseTableBody,
  TableCaption as BaseTableCaption,
  TableFooter as BaseTableFooter,
  TableHeader as BaseTableHeader,
} from "@/components/ui/tables/table";

const tableFooterPresentations = cva("", {
  variants: {
    presentation: {
      transparent: "bg-transparent",
    },
  },
});

const TableFooter = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTableFooter> &
  VariantProps<typeof tableFooterPresentations>) => (
  <BaseTableFooter
    className={cn(tableFooterPresentations({ presentation }), className)}
    {...props}
  />
);

const tablePresentations = cva("", {
  variants: {
    presentation: {
      compact: "text-xs",
    },
  },
});

const Table = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTable> &
  VariantProps<typeof tablePresentations>) => (
  <BaseTable
    className={cn(tablePresentations({ presentation }), className)}
    {...props}
  />
);

const TableBody = (props: ComponentProps<typeof BaseTableBody>) => (
  <BaseTableBody {...props} />
);

const TableCaption = (props: ComponentProps<typeof BaseTableCaption>) => (
  <BaseTableCaption {...props} />
);

const TableHeader = (props: ComponentProps<typeof BaseTableHeader>) => (
  <BaseTableHeader {...props} />
);

export { Table, TableBody, TableCaption, TableFooter, TableHeader };
