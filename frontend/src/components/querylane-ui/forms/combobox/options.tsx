import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { CheckIcon } from "lucide-react";
import { BaseUiChoiceItem } from "@/features/ui-agent/base/adapter";
import { cn } from "@/lib/utils";

function ComboboxItem({
  className,
  children,
  label,
  ...props
}: Omit<ComboboxPrimitive.Item.Props, "value"> & {
  label?: string;
  value?: unknown;
}) {
  return (
    <BaseUiChoiceItem value={props.value}>
      <ComboboxPrimitive.Item
        className={cn(
          "relative flex cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-highlighted:bg-muted data-highlighted:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50",
          className
        )}
        data-querylane-agent-value={JSON.stringify(props.value)}
        data-querylane-label={label}
        {...props}
      >
        {children}
        <ComboboxPrimitive.ItemIndicator className="absolute right-2">
          <CheckIcon aria-hidden="true" className="size-4" />
        </ComboboxPrimitive.ItemIndicator>
      </ComboboxPrimitive.Item>
    </BaseUiChoiceItem>
  );
}

function ComboboxList({ className, ...props }: ComboboxPrimitive.List.Props) {
  return (
    <ComboboxPrimitive.List
      className={cn(
        "max-h-72 min-h-0 scroll-py-1 overflow-y-auto p-1",
        className
      )}
      {...props}
    />
  );
}

function ComboboxEmpty({
  className,
  children,
  ...props
}: ComboboxPrimitive.Empty.Props) {
  return (
    <ComboboxPrimitive.Empty {...props}>
      {children === null || children === undefined ? null : (
        <div className={cn("py-6 text-center text-sm", className)}>
          {children}
        </div>
      )}
    </ComboboxPrimitive.Empty>
  );
}

export { ComboboxEmpty, ComboboxItem, ComboboxList };
