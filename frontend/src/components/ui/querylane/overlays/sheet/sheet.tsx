import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Sheet as BaseSheet,
  SheetClose as BaseSheetClose,
  SheetContent as BaseSheetContent,
  SheetTrigger as BaseSheetTrigger,
} from "@/components/ui/overlays/sheet/sheet";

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

const SheetContent = ({
  width,
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSheetContent> &
  VariantProps<typeof sheetContentPresentations>) => (
  <BaseSheetContent
    className={cn(
      sheetContentPresentations({ presentation, width }),
      className
    )}
    {...props}
  />
);

const Sheet = (props: ComponentProps<typeof BaseSheet>) => (
  <BaseSheet {...props} />
);

const SheetClose = (props: ComponentProps<typeof BaseSheetClose>) => (
  <BaseSheetClose {...props} />
);

const SheetTrigger = (props: ComponentProps<typeof BaseSheetTrigger>) => (
  <BaseSheetTrigger {...props} />
);

export { Sheet, SheetClose, SheetContent, SheetTrigger };
