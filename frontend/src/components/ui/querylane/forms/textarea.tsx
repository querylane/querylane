import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import { Textarea as BaseTextarea } from "@/components/ui/forms/textarea";

const textareaPresentations = cva("", {
  variants: {
    presentation: {
      diagnostic: "bg-muted/40 font-mono text-xs text-muted-foreground",
    },
  },
});

const Textarea = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseTextarea> &
  VariantProps<typeof textareaPresentations>) => (
  <BaseTextarea
    className={cn(textareaPresentations({ presentation }), className)}
    {...props}
  />
);

export { Textarea };
