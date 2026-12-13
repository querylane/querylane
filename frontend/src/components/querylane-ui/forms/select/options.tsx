import type { ComponentProps } from "react";
import {
  SelectGroup as BaseSelectGroup,
  SelectItem as BaseSelectItem,
  SelectLabel as BaseSelectLabel,
  SelectSeparator as BaseSelectSeparator,
} from "@/components/ui/forms/select/options";
import { cn } from "@/lib/utils";

function SelectGroup(props: ComponentProps<typeof BaseSelectGroup>) {
  return <BaseSelectGroup {...props} />;
}

function SelectItem({
  presentation,
  className,
  ...props
}: ComponentProps<typeof BaseSelectItem> & {
  presentation?: "onboarding" | undefined;
}) {
  return (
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
}

function SelectLabel(props: ComponentProps<typeof BaseSelectLabel>) {
  return <BaseSelectLabel {...props} />;
}

function SelectSeparator(props: ComponentProps<typeof BaseSelectSeparator>) {
  return <BaseSelectSeparator {...props} />;
}

export { SelectGroup, SelectItem, SelectLabel, SelectSeparator };
