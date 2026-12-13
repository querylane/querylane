import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  DialogDescription as BaseDialogDescription,
  DialogFooter as BaseDialogFooter,
  DialogHeader as BaseDialogHeader,
  DialogTitle as BaseDialogTitle,
} from "@/components/ui/overlays/dialog/layout";
import { cn } from "@/lib/utils";

const dialogHeaderPresentations = cva("", {
  variants: {
    presentation: {
      closeable: "pr-10",
    },
  },
});

function DialogHeader({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseDialogHeader> &
  VariantProps<typeof dialogHeaderPresentations>) {
  return (
    <BaseDialogHeader
      className={cn(dialogHeaderPresentations({ presentation }), className)}
      {...props}
    />
  );
}

function DialogDescription(
  props: ComponentProps<typeof BaseDialogDescription>
) {
  return <BaseDialogDescription {...props} />;
}

function DialogFooter(props: ComponentProps<typeof BaseDialogFooter>) {
  return <BaseDialogFooter {...props} />;
}

function DialogTitle(props: ComponentProps<typeof BaseDialogTitle>) {
  return <BaseDialogTitle {...props} />;
}

export { DialogDescription, DialogFooter, DialogHeader, DialogTitle };
