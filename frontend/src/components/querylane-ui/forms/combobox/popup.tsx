import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { SearchIcon } from "lucide-react";
import { useContext } from "react";
import { Input } from "@/components/ui/forms/input";
import { useBaseUiSafety } from "@/features/ui-agent/base/safety-context";
import { cn } from "@/lib/utils";
import { ComboboxDismissContext } from "./dismissal";

function ComboboxContent({
  className,
  onBlur,
  finalFocus,
  ...props
}: ComboboxPrimitive.Popup.Props) {
  const safety = useBaseUiSafety(props);
  const dismissal = useContext(ComboboxDismissContext);

  return (
    <ComboboxPrimitive.Portal>
      <ComboboxPrimitive.Positioner
        align="start"
        className="z-50"
        sideOffset={4}
      >
        <ComboboxPrimitive.Popup
          className={cn(
            "flex max-h-(--available-height) w-60 max-w-(--available-width) origin-(--transform-origin) flex-col rounded-md bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
            className
          )}
          {...props}
          {...safety}
          finalFocus={
            finalFocus ?? (() => dismissal?.allowFocusReturn() ?? true)
          }
          onBlur={(event) => {
            onBlur?.(event);

            const next = event.relatedTarget;

            if (
              dismissal &&
              next instanceof HTMLElement &&
              !event.currentTarget.contains(next)
            ) {
              dismissal.closeFromOutside();
            }
          }}
        />
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

function ComboboxInput({ className, ...props }: ComboboxPrimitive.Input.Props) {
  return (
    <div className="relative shrink-0 p-1 pb-0">
      <ComboboxPrimitive.Input
        className={cn("h-8 pl-8", className)}
        render={<Input />}
        {...props}
      />
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
      />
    </div>
  );
}

export { ComboboxContent, ComboboxInput };
