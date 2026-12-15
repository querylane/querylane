import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  SheetDescription as BaseSheetDescription,
  SheetFooter as BaseSheetFooter,
  SheetHeader as BaseSheetHeader,
  SheetTitle as BaseSheetTitle,
} from "@/components/ui/overlays/sheet/layout";

const sheetHeaderPresentations = cva("", {
  variants: {
    presentation: {
      drawer: "border-b px-5 py-4 pr-14",
      "record-drawer": "gap-2 border-b px-5 py-3.5 pr-14",
      inspector: "border-b border-border pr-12",
      divided: "border-b border-border",
    },
  },
});

const SheetHeader = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSheetHeader> &
  VariantProps<typeof sheetHeaderPresentations>) => (
  <BaseSheetHeader
    className={cn(sheetHeaderPresentations({ presentation }), className)}
    {...props}
  />
);

const sheetTitlePresentations = cva("", {
  variants: {
    presentation: {
      heading: "text-base",
      identifier: "truncate font-mono text-base font-semibold",
      query: "font-mono text-sm font-semibold",
      record: "font-mono text-base leading-snug",
    },
  },
});

const SheetTitle = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSheetTitle> &
  VariantProps<typeof sheetTitlePresentations>) => (
  <BaseSheetTitle
    className={cn(sheetTitlePresentations({ presentation }), className)}
    {...props}
  />
);

const sheetDescriptionPresentations = cva("", {
  variants: {
    presentation: {
      identifier: "font-mono text-xs",
    },
  },
});

const SheetDescription = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSheetDescription> &
  VariantProps<typeof sheetDescriptionPresentations>) => (
  <BaseSheetDescription
    className={cn(sheetDescriptionPresentations({ presentation }), className)}
    {...props}
  />
);

const SheetFooter = (props: ComponentProps<typeof BaseSheetFooter>) => (
  <BaseSheetFooter {...props} />
);

export { SheetDescription, SheetFooter, SheetHeader, SheetTitle };
