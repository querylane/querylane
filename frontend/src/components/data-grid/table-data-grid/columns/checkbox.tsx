import { cn } from "cn";
import { CheckIcon, MinusIcon } from "lucide-react";
import type { RenderCheckboxProps } from "react-data-grid";
import { renderCheckbox } from "react-data-grid";

const SELECT_ALL_ARIA_LABEL = "Select All";

const DataGridCheckbox = (props: RenderCheckboxProps) => {
  let selectAllTitle: string | undefined;

  if (props["aria-label"] === SELECT_ALL_ARIA_LABEL) {
    selectAllTitle =
      props.indeterminate === true || props.checked === true
        ? "Clear selection"
        : "Select all rows on this page";
  }

  const checkboxProps: RenderCheckboxProps & { title: string | undefined } = {
    ...props,
    title: selectAllTitle,
  };

  const isMarked = props.indeterminate === true || props.checked === true;

  return (
    <span
      className={cn(
        "relative mx-auto flex size-4 shrink-0 items-center justify-center rounded-control-sm border border-input text-primary-foreground shadow-xs transition-shadow dark:bg-input/30",
        "has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
        isMarked && "border-primary bg-primary dark:bg-primary",
        props.disabled === true && "opacity-50"
      )}
      data-querylane-slot="grid-checkbox"
    >
      {renderCheckbox(checkboxProps)}
      {props.indeterminate === true ? (
        <MinusIcon aria-hidden={true} className="size-3.5" />
      ) : (
        props.checked === true && (
          <CheckIcon aria-hidden={true} className="size-3.5" />
        )
      )}
    </span>
  );
};

export { DataGridCheckbox };
