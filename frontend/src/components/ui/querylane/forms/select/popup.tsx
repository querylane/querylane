import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import { SelectContent as BaseSelectContent } from "@/components/ui/forms/select/popup";

const selectContentPresentations = cva("", {
  variants: {
    presentation: {
      onboarding:
        "rounded-card border border-white/10 bg-onboarding-surface p-2 text-white shadow-(--shadow-onboarding-control)",
    },
  },
});

const SelectContent = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSelectContent> &
  VariantProps<typeof selectContentPresentations>) => (
  <BaseSelectContent
    className={cn(selectContentPresentations({ presentation }), className)}
    {...props}
  />
);

export { SelectContent };
