import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  DialogDescription as BaseDialogDescription,
  DialogFooter as BaseDialogFooter,
  DialogHeader as BaseDialogHeader,
  DialogTitle as BaseDialogTitle,
} from "@/components/ui/overlays/dialog/layout";

const dialogHeaderPresentations = cva("", {
  variants: {
    presentation: {
      closeable: "pr-10",
    },
  },
});

const DialogHeader = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseDialogHeader> &
  VariantProps<typeof dialogHeaderPresentations>) => (
  <BaseDialogHeader
    className={cn(dialogHeaderPresentations({ presentation }), className)}
    {...props}
  />
);

const DialogDescription = (
  props: ComponentProps<typeof BaseDialogDescription>
) => <BaseDialogDescription {...props} />;

const DialogFooter = (props: ComponentProps<typeof BaseDialogFooter>) => (
  <BaseDialogFooter {...props} />
);

const DialogTitle = (props: ComponentProps<typeof BaseDialogTitle>) => (
  <BaseDialogTitle {...props} />
);

export { DialogDescription, DialogFooter, DialogHeader, DialogTitle };
