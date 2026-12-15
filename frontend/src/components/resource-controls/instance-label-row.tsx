import type { ChangeDetails, ChangeSource } from "@ui-sdk/core";
import { X } from "lucide-react";
import { Button } from "@/components/ui/buttons/button";
import { Input } from "@/components/ui/forms/input";

interface LabelEntry {
  id: string;
  key: string;
  value: string;
}

const EMPTY_LABEL_MESSAGES: string[] = [];

export const InstanceLabelRow = ({
  disabled,
  errorId,
  index,
  label,
  messages = EMPTY_LABEL_MESSAGES,
  onChange,
  onRemove,
  configurationField,
}: {
  disabled?: boolean;
  errorId: string;
  index: number;
  label: LabelEntry;
  messages?: string[] | undefined;
  onChange: (label: LabelEntry, source: ChangeSource) => unknown;
  onRemove?: ((source: ChangeSource) => void) | undefined;
  configurationField?: string | undefined;
}) => {
  const invalid = messages.length > 0;
  const describedBy = invalid ? errorId : undefined;

  const changeKey = (value: string, details: ChangeDetails<"input-change">) => {
    if (onChange({ ...label, key: value }, details.source) === false) {
      details.cancel();
    }
  };

  const changeValue = (
    value: string,
    details: ChangeDetails<"input-change">
  ) => {
    if (onChange({ ...label, value }, details.source) === false) {
      details.cancel();
    }
  };

  const removeLabel = (
    _event: React.MouseEvent<HTMLButtonElement>,
    details: ChangeDetails<"press">
  ) => {
    onRemove?.(details.source);
  };

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <Input
          aria-describedby={describedBy}
          aria-invalid={invalid}
          aria-label={`Label key ${index + 1}`}
          data-instance-config-field={configurationField}
          data-label-key-input=""
          disabled={disabled}
          onValueChange={changeKey}
          placeholder="Key"
          value={label.key}
        />
        <Input
          aria-describedby={describedBy}
          aria-invalid={invalid}
          aria-label={`Label value ${index + 1}`}
          disabled={disabled}
          onValueChange={changeValue}
          placeholder="Value"
          value={label.value}
        />
        {onRemove ? (
          <Button
            aria-label="Remove label"
            onClick={removeLabel}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        ) : null}
      </div>
      {invalid ? (
        <div
          className="text-sm [overflow-wrap:anywhere] text-destructive"
          id={errorId}
          role="alert"
        >
          {messages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
};
