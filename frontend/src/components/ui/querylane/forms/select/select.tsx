import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Select as BaseSelect,
  SelectTrigger as BaseSelectTrigger,
  SelectValue as BaseSelectValue,
} from "@/components/ui/forms/select/select";

const Select = <Value, Multiple extends boolean | undefined = false>(
  props: ComponentProps<typeof BaseSelect<Value, Multiple>>
) => <BaseSelect<Value, Multiple> {...props} />;

const selectTriggerPresentations = cva("", {
  variants: {
    presentation: {
      identifier: "font-mono",
      compact: "gap-1 text-xs",
      onboarding:
        "rounded-lg border-white/10 bg-white/3 px-3 py-0 text-sm leading-none text-white focus-visible:border-onboarding-focus focus-visible:ring-onboarding-focus/25 [&_svg]:text-white/68",
    },
  },
});

const SelectTrigger = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSelectTrigger> &
  VariantProps<typeof selectTriggerPresentations>) => (
  <BaseSelectTrigger
    className={cn(selectTriggerPresentations({ presentation }), className)}
    {...props}
  />
);

const SelectValue = (props: ComponentProps<typeof BaseSelectValue>) => (
  <BaseSelectValue {...props} />
);

export { Select, SelectTrigger, SelectValue };
