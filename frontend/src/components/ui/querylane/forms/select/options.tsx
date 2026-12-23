import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  SelectGroup as BaseSelectGroup,
  SelectItem as BaseSelectItem,
  SelectLabel as BaseSelectLabel,
  SelectSeparator as BaseSelectSeparator,
} from "@/components/ui/forms/select/options";

const SelectGroup = (props: ComponentProps<typeof BaseSelectGroup>) => (
  <BaseSelectGroup {...props} />
);

const SelectItem = ({
  presentation,
  className,
  ...props
}: ComponentProps<typeof BaseSelectItem> & {
  presentation?: "onboarding" | undefined;
}) => (
  <BaseSelectItem
    className={cn(
      "[&>[data-querylane-slot=select-item-text]]:min-w-0 [&>[data-querylane-slot=select-item-text]]:shrink [&>[data-querylane-slot=select-item-text]]:flex-col [&>[data-querylane-slot=select-item-text]]:items-start [&>[data-querylane-slot=select-item-text]]:gap-0.5 [&>[data-querylane-slot=select-item-text]]:whitespace-normal",
      presentation === "onboarding" &&
        "rounded-xl px-4 py-3 text-white focus:bg-white/7 focus:text-white",
      className
    )}
    {...props}
  />
);

const SelectLabel = (props: ComponentProps<typeof BaseSelectLabel>) => (
  <BaseSelectLabel {...props} />
);

const SelectSeparator = (props: ComponentProps<typeof BaseSelectSeparator>) => (
  <BaseSelectSeparator {...props} />
);

export { SelectGroup, SelectItem, SelectLabel, SelectSeparator };
