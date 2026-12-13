import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { SelectContent as BaseSelectContent } from "@/components/ui/forms/select/popup";
import { cn } from "@/lib/utils";

const selectContentPresentations = cva("", {
  variants: {
    presentation: {
      onboarding:
        "rounded-card border border-white/10 bg-onboarding-surface p-2 text-white shadow-(--shadow-onboarding-control)",
    },
  },
});

function SelectContent({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSelectContent> &
  VariantProps<typeof selectContentPresentations>) {
  return (
    <BaseSelectContent
      className={cn(selectContentPresentations({ presentation }), className)}
      {...props}
    />
  );
}

export { SelectContent };
