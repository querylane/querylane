import { cn } from "cn";
import type { ComponentProps } from "react";
import { SelectValue as NativeSelectValue } from "@/components/ui/forms/select/select";
import { OverflowTooltip } from "@/components/ui/querylane/overlays/overflow-tooltip";

const SelectValue = ({
  presentation,
  className,
  ...props
}: ComponentProps<typeof NativeSelectValue> & {
  presentation?: "onboarding-value" | undefined;
}) => (
  <OverflowTooltip
    className={cn("flex flex-1 text-left", className)}
    data-querylane-slot="select-value"
    presentation={presentation}
  >
    <NativeSelectValue {...props} />
  </OverflowTooltip>
);

const SelectItemDescription = ({
  className,
  ...props
}: ComponentProps<"span">) => (
  <span
    className={cn(
      "block text-xs leading-snug text-muted-foreground",
      className
    )}
    data-querylane-slot="select-item-description"
    {...props}
  />
);

export { SelectItemDescription, SelectValue };
