import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  Sheet as BaseSheet,
  SheetClose as BaseSheetClose,
  SheetContent as BaseSheetContent,
  SheetTrigger as BaseSheetTrigger,
} from "@/components/ui/overlays/sheet/sheet";
import { cn } from "@/lib/utils";

const sheetContentPresentations = cva("", {
  variants: {
    presentation: {
      flush: "gap-0",
      detail: "gap-0 p-0",
    },
    width: {
      detail:
        "data-[side=right]:w-[min(calc(100vw-1rem),clamp(34rem,45vw,60rem))] data-[side=right]:sm:max-w-none",
    },
  },
});

function SheetContent({
  width,
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSheetContent> &
  VariantProps<typeof sheetContentPresentations>) {
  return (
    <BaseSheetContent
      className={cn(
        sheetContentPresentations({ presentation, width }),
        className
      )}
      {...props}
    />
  );
}

function Sheet(props: ComponentProps<typeof BaseSheet>) {
  return <BaseSheet {...props} />;
}

function SheetClose(props: ComponentProps<typeof BaseSheetClose>) {
  return <BaseSheetClose {...props} />;
}

function SheetTrigger(props: ComponentProps<typeof BaseSheetTrigger>) {
  return <BaseSheetTrigger {...props} />;
}

export { Sheet, SheetClose, SheetContent, SheetTrigger };
