import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Dialog as BaseDialog,
  DialogClose as BaseDialogClose,
  DialogContent as BaseDialogContent,
  DialogOverlay as BaseDialogOverlay,
  DialogTrigger as BaseDialogTrigger,
} from "@/components/ui/overlays/dialog/dialog";

const dialogContentPresentations = cva("", {
  variants: {
    presentation: {
      "query-plan":
        "flex h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-none flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-none",
      spacious: "gap-4",
      canvas: "gap-3 p-3 sm:p-4",
      compact: "p-4",
      "spacious-padded": "gap-4 p-4",
    },
  },
});

const DialogContent = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseDialogContent> &
  VariantProps<typeof dialogContentPresentations>) => (
  <BaseDialogContent
    className={cn(dialogContentPresentations({ presentation }), className)}
    {...props}
  />
);

const Dialog = (props: ComponentProps<typeof BaseDialog>) => (
  <BaseDialog {...props} />
);

const DialogClose = (props: ComponentProps<typeof BaseDialogClose>) => (
  <BaseDialogClose {...props} />
);

const DialogOverlay = (props: ComponentProps<typeof BaseDialogOverlay>) => (
  <BaseDialogOverlay {...props} />
);

const DialogTrigger = (props: ComponentProps<typeof BaseDialogTrigger>) => (
  <BaseDialogTrigger {...props} />
);

export { Dialog, DialogClose, DialogContent, DialogOverlay, DialogTrigger };
