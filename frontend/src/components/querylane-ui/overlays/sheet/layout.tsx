import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  SheetDescription as BaseSheetDescription,
  SheetFooter as BaseSheetFooter,
  SheetHeader as BaseSheetHeader,
  SheetTitle as BaseSheetTitle,
} from "@/components/ui/overlays/sheet/layout";
import { cn } from "@/lib/utils";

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

function SheetHeader({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSheetHeader> &
  VariantProps<typeof sheetHeaderPresentations>) {
  return (
    <BaseSheetHeader
      className={cn(sheetHeaderPresentations({ presentation }), className)}
      {...props}
    />
  );
}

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

function SheetTitle({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSheetTitle> &
  VariantProps<typeof sheetTitlePresentations>) {
  return (
    <BaseSheetTitle
      className={cn(sheetTitlePresentations({ presentation }), className)}
      {...props}
    />
  );
}

const sheetDescriptionPresentations = cva("", {
  variants: {
    presentation: {
      identifier: "font-mono text-xs",
    },
  },
});

function SheetDescription({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSheetDescription> &
  VariantProps<typeof sheetDescriptionPresentations>) {
  return (
    <BaseSheetDescription
      className={cn(sheetDescriptionPresentations({ presentation }), className)}
      {...props}
    />
  );
}

function SheetFooter(props: ComponentProps<typeof BaseSheetFooter>) {
  return <BaseSheetFooter {...props} />;
}

export { SheetDescription, SheetFooter, SheetHeader, SheetTitle };
