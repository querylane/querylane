import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import { Label as BaseLabel } from "@/components/ui/forms/label";

const labelPresentations = cva("", {
  variants: {
    presentation: {
      onboarding: "text-sm font-medium text-white",
      compact: "text-xs",
      column: "gap-2 font-normal",
    },
  },
});

const Label = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseLabel> &
  VariantProps<typeof labelPresentations>) => (
  <BaseLabel
    className={cn(labelPresentations({ presentation }), className)}
    {...props}
  />
);

export { Label };
