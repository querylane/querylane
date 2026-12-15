import { Select as SelectPrimitive } from "@base-ui/react/select";
import type { ChangeDetails } from "@ui-sdk/core";
import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import { createContext, useContext } from "react";
import {
  INITIAL_CHOICE_AGENT_VALUE,
  useChoiceAgentValue,
} from "@/components/ui/forms/choice-agent-value";
import {
  BaseUiChoices,
  BaseUiChoiceTrigger,
} from "@/features/ui-agent/base/adapter";
import { dispatchBaseUiChange } from "@/lib/base-ui-change";

const SelectAgentValueContext = createContext(INITIAL_CHOICE_AGENT_VALUE);

type Selected<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? Value[] : Value;

const Select = <Value, Multiple extends boolean | undefined = false>({
  onValueChange,
  ...props
}: Omit<SelectPrimitive.Root.Props<Value, Multiple>, "onValueChange"> & {
  onValueChange?:
    | ((
        value: Selected<Value, Multiple> | null,
        details: ChangeDetails<"item-press">
      ) => void)
    | undefined;
}) => {
  const { agentValue, setObservedValue } = useChoiceAgentValue(props);

  const handleValueChange = (
    value: Selected<Value, Multiple> | null,
    details: SelectPrimitive.Root.ChangeEventDetails
  ) => {
    dispatchBaseUiChange(onValueChange, value, {
      ...details,
      reason: "item-press",
    });

    if (!details.isCanceled) {
      setObservedValue(value);
    }
  };

  return (
    <BaseUiChoices kind="select" markers={props}>
      <SelectAgentValueContext value={agentValue}>
        <SelectPrimitive.Root {...props} onValueChange={handleValueChange} />
      </SelectAgentValueContext>
    </BaseUiChoices>
  );
};

const SelectValue = ({ className, ...props }: SelectPrimitive.Value.Props) => (
  <SelectPrimitive.Value
    className={cn("flex flex-1 text-left", className)}
    data-querylane-slot="select-value"
    {...props}
  />
);

const SelectTrigger = ({
  className,
  size = "default",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: "sm" | "default";
}) => {
  const agentValue = useContext(SelectAgentValueContext);

  return (
    <BaseUiChoiceTrigger>
      <SelectPrimitive.Trigger
        className={cn(
          "flex w-fit items-center justify-between gap-1.5 rounded-md border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap shadow-xs transition outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground *:data-[querylane-slot=select-value]:line-clamp-1 *:data-[querylane-slot=select-value]:flex *:data-[querylane-slot=select-value]:items-center *:data-[querylane-slot=select-value]:gap-1.5 data-[size=default]:h-9 data-[size=sm]:h-8 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          className
        )}
        data-querylane-agent-multiple={agentValue.multiple || undefined}
        data-querylane-agent-readonly={agentValue.readOnly || undefined}
        data-querylane-agent-value={JSON.stringify(agentValue.value)}
        data-querylane-slot="select-trigger"
        data-size={size}
        {...props}
      >
        {children}
        <SelectPrimitive.Icon
          render={
            <ChevronDownIcon className="pointer-events-none size-4 text-muted-foreground" />
          }
        />
      </SelectPrimitive.Trigger>
    </BaseUiChoiceTrigger>
  );
};

export { Select, SelectTrigger, SelectValue };
