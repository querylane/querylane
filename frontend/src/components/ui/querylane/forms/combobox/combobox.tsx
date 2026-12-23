import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { cn } from "cn";
import { createContext, useContext, useRef } from "react";
import { Button } from "@/components/ui/buttons/button";
import {
  INITIAL_CHOICE_AGENT_VALUE,
  useChoiceAgentValue,
} from "@/components/ui/forms/choice-agent-value";
import {
  BaseUiChoices,
  BaseUiChoiceTrigger,
} from "@/features/ui-agent/base/adapter";
import { ComboboxDismissContext } from "./dismissal";

const ComboboxAgentValueContext = createContext(INITIAL_CHOICE_AGENT_VALUE);

const Combobox = <
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
>(
  props: ComboboxPrimitive.Root.Props<Value, Multiple, Item>
) => {
  const internalActionsRef = useRef<ComboboxPrimitive.Root.Actions | null>(
    null
  );

  const outsideFocusRef = useRef(false);
  const actionsRef = props.actionsRef ?? internalActionsRef;

  const { agentValue, setObservedValue } = useChoiceAgentValue(props);

  const handleValueChange = (
    value: Parameters<NonNullable<typeof props.onValueChange>>[0],
    details: ComboboxPrimitive.Root.ChangeEventDetails
  ) => {
    props.onValueChange?.(value, details);

    if (!details.isCanceled) {
      setObservedValue(value);
    }
  };

  const handleOpenChange = (
    open: boolean,
    details: ComboboxPrimitive.Root.OpenChangeEventDetails
  ) => {
    if (open) {
      outsideFocusRef.current = false;
    }

    props.onOpenChange?.(open, details);
  };

  return (
    <ComboboxDismissContext
      value={{
        closeFromOutside: () => {
          outsideFocusRef.current = true;

          actionsRef.current?.close();
        },
        allowFocusReturn: () => !outsideFocusRef.current,
      }}
    >
      <ComboboxAgentValueContext value={agentValue}>
        <BaseUiChoices kind="combobox" markers={props}>
          <ComboboxPrimitive.Root
            autoHighlight={true}
            {...props}
            actionsRef={actionsRef}
            onOpenChange={handleOpenChange}
            onValueChange={handleValueChange}
          />
        </BaseUiChoices>
      </ComboboxAgentValueContext>
    </ComboboxDismissContext>
  );
};

const ComboboxTrigger = ({
  className,
  presentation,
  ...props
}: ComboboxPrimitive.Trigger.Props & { presentation?: "sidebar" }) => {
  const agentValue = useContext(ComboboxAgentValueContext);

  return (
    <BaseUiChoiceTrigger>
      <ComboboxPrimitive.Trigger
        className={cn(
          presentation === "sidebar" &&
            "h-9 w-full justify-start gap-2 rounded-md border-sidebar-border bg-sidebar-accent px-2.5 text-left shadow-sm hover:border-ring hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-popup-open:border-ring",
          className
        )}
        data-querylane-agent-multiple={agentValue.multiple || undefined}
        data-querylane-agent-readonly={agentValue.readOnly || undefined}
        data-querylane-agent-value={JSON.stringify(agentValue.value)}
        render={<Button type="button" variant="outline" />}
        {...props}
      />
    </BaseUiChoiceTrigger>
  );
};

export { Combobox, ComboboxTrigger };
