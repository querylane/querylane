import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { createContext, useContext, useRef, useState } from "react";
import { Button } from "@/components/ui/buttons/button";
import {
  BaseUiChoices,
  BaseUiChoiceTrigger,
} from "@/features/ui-agent/base/adapter";
import { cn } from "@/lib/utils";
import { ComboboxDismissContext } from "./dismissal";

const ComboboxAgentValueContext = createContext<{
  value: unknown;
  readOnly: boolean;
  multiple: boolean;
}>({ value: null, readOnly: false, multiple: false });

function Combobox<
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
>(props: ComboboxPrimitive.Root.Props<Value, Multiple, Item>) {
  const internalActionsRef = useRef<ComboboxPrimitive.Root.Actions | null>(
    null
  );

  const outsideFocusRef = useRef(false);
  const actionsRef = props.actionsRef ?? internalActionsRef;

  const [observedValue, setObservedValue] = useState<unknown>(
    props.defaultValue ?? null
  );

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
      <ComboboxAgentValueContext
        value={{
          value: props.value === undefined ? observedValue : props.value,
          readOnly: props.readOnly === true,
          multiple: props.multiple === true,
        }}
      >
        <BaseUiChoices kind="combobox" markers={props}>
          <ComboboxPrimitive.Root
            autoHighlight={true}
            {...props}
            actionsRef={actionsRef}
            onOpenChange={(open, details) => {
              if (open) {
                outsideFocusRef.current = false;
              }

              props.onOpenChange?.(open, details);
            }}
            onValueChange={(value, details) => {
              props.onValueChange?.(value, details);

              if (!details.isCanceled) {
                setObservedValue(value);
              }
            }}
          />
        </BaseUiChoices>
      </ComboboxAgentValueContext>
    </ComboboxDismissContext>
  );
}

function ComboboxTrigger({
  className,
  presentation,
  ...props
}: ComboboxPrimitive.Trigger.Props & { presentation?: "sidebar" }) {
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
}

export { Combobox, ComboboxTrigger };
