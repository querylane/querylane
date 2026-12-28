import type { RefObject } from "react";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Input } from "@/components/ui/querylane/forms/input";
import { isNonEmptyString } from "@/lib/value-guards";

export const ConnectionStringPasteForm = ({
  connectionStringError,
  connectionStringErrorId,
  connectionStringId,
  connectionStringInputRef,
  connectionStringValue,
  onApply,
  onErrorReset,
  onValueChange,
}: {
  connectionStringError: string | null;
  connectionStringErrorId: string;
  connectionStringId: string;
  connectionStringInputRef: RefObject<HTMLInputElement | null>;
  connectionStringValue: string;
  onApply: () => void;
  onErrorReset: () => void;
  onValueChange: (value: string) => void;
}) => {
  const applyOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      onApply();
    }
  };

  const changeValue = (value: string) => {
    onValueChange(value);

    onErrorReset();
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <label className="sr-only" htmlFor={connectionStringId}>
          PostgreSQL connection string
        </label>
        <div className="flex gap-3">
          <Input
            aria-describedby={
              isNonEmptyString(connectionStringError)
                ? connectionStringErrorId
                : undefined
            }
            aria-invalid={
              isNonEmptyString(connectionStringError) ? true : undefined
            }
            autoComplete="off"
            className="h-9 flex-1"
            data-agent-secret={true}
            id={connectionStringId}
            onKeyDown={applyOnEnter}
            onValueChange={changeValue}
            placeholder="postgres://user:password@host:5432/database"
            presentation="onboarding-connection"
            ref={connectionStringInputRef}
            type="text"
            value={connectionStringValue}
          />
          <Button
            className="h-9"
            disabled={connectionStringValue.trim().length === 0}
            onClick={onApply}
            presentation="onboarding-primary"
          >
            Apply
          </Button>
        </div>
        {isNonEmptyString(connectionStringError) ? (
          <p
            className="text-sm text-negative-300/90"
            id={connectionStringErrorId}
            role="alert"
          >
            {connectionStringError}
          </p>
        ) : (
          <p className="text-sm text-white/44">
            Supported:
            postgres://user:password@host:port/database?sslmode=require
          </p>
        )}
      </div>
    </div>
  );
};
