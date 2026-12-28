import {
  CheckboxIndicator,
  Checkbox as CheckboxPrimitive,
} from "@ui-sdk/react/checkbox";
import { cn } from "cn";
import { CheckIcon } from "lucide-react";
import type * as React from "react";

type CheckboxProps = React.ComponentProps<typeof CheckboxPrimitive>;
type CheckedChange = NonNullable<CheckboxProps["onCheckedChange"]>;

function Checkbox({
  className,
  checked,
  indeterminate = false,
  onCheckedChange,
  ...props
}: Omit<CheckboxProps, "checked" | "defaultChecked" | "onCheckedChange"> & {
  checked?: boolean;
  defaultChecked?: boolean;
  indeterminate?: boolean;
  onCheckedChange?: (
    value: boolean,
    details: Parameters<CheckedChange>[1]
  ) => void;
}) {
  return (
    <CheckboxPrimitive
      className={cn(
        "peer relative flex size-4 shrink-0 items-center justify-center rounded-control-sm border border-input shadow-xs transition-shadow outline-none group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:border-input after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary dark:data-checked:bg-primary",
        className
      )}
      data-querylane-slot="checkbox"
      {...props}
      {...(indeterminate || checked !== undefined
        ? { checked: indeterminate ? "indeterminate" : checked }
        : {})}
      onCheckedChange={(next, details) => {
        // A mixed state is supplied by the owner, not an editable value.
        // Keep clearing a partial selection a human decision.
        if (
          typeof next !== "boolean" ||
          (indeterminate && !next && details.source === "agent")
        ) {
          details.cancel();
          return;
        }
        onCheckedChange?.(next, details);
      }}
    >
      <CheckboxIndicator
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
        data-querylane-slot="checkbox-indicator"
      >
        <CheckIcon aria-hidden="true" />
      </CheckboxIndicator>
    </CheckboxPrimitive>
  );
}

export { Checkbox };
