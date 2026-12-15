import { cn } from "cn";
import { ArrowLeft, LoaderCircle, Plus, Unplug } from "lucide-react";
import { useId } from "react";
import { InstanceLabelRow } from "@/components/resource-controls/instance-label-row";
import { Button } from "@/components/ui/buttons/button";
import { Input } from "@/components/ui/forms/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/querylane/layout/accordion";
import { unassignedLabelMessages } from "@/features/new-instance/label-errors";
import type {
  CreateInstanceFormState,
  CreateInstanceLabel,
  InlineNotice,
} from "@/features/new-instance/workflow";
import { createInstanceLabel } from "@/features/new-instance/workflow";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  CreateInstanceFieldName,
  CreateInstanceFormErrors,
} from "@/routes/new-instance-validation";

const LabelsEditor = ({
  error,
  rowErrors = EMPTY_LABEL_ERRORS,
  labels,
  onChange,
}: {
  error?: string | undefined;
  rowErrors?: Record<string, string[]> | undefined;
  labels: CreateInstanceLabel[];
  onChange: (labels: CreateInstanceLabel[]) => void;
}) => {
  const errorId = useId();
  const generalMessages = unassignedLabelMessages(error, rowErrors);

  const addLabel = () => {
    onChange([...labels, createInstanceLabel()]);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm">Labels</span>
        <Button onClick={addLabel} size="sm" type="button" variant="outline">
          <Plus className="size-3" />
          Add label
        </Button>
      </div>
      {labels.length > 0 ? (
        <div className="space-y-2">
          {labels.map((label, index) => {
            const updateLabel = (updated: CreateInstanceLabel) => {
              onChange(
                labels.map((entry) => (entry.id === label.id ? updated : entry))
              );
            };

            const removeLabel = () => {
              onChange(labels.filter((entry) => entry.id !== label.id));
            };

            return (
              <InstanceLabelRow
                errorId={`${errorId}-${label.id}`}
                index={index}
                key={label.id}
                label={label}
                messages={rowErrors[label.id]}
                onChange={updateLabel}
                onRemove={removeLabel}
              />
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No labels. Labels help organize and filter instances.
        </p>
      )}
      {generalMessages.length > 0 ? (
        <p
          className="text-sm whitespace-pre-line text-destructive"
          id={errorId}
          role="alert"
        >
          {generalMessages.join("\n")}
        </p>
      ) : null}
    </div>
  );
};

const EMPTY_LABEL_ERRORS: Record<string, string[]> = {};

export const CreateInstancePageHeader = ({
  onBack,
}: {
  onBack: () => void;
}) => (
  <div className="flex items-center gap-3">
    <Button aria-label="Back" onClick={onBack} size="icon" variant="ghost">
      <ArrowLeft className="size-4" />
      <span className="sr-only">Back</span>
    </Button>
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">
        Postgres server to manage
      </h1>
      <p className="text-sm text-muted-foreground">
        Step 2: connect an application, production, or analytics PostgreSQL
        server for Querylane to administer.
      </p>
    </div>
  </div>
);

export const CreateInstanceAdvancedSection = ({
  formErrors,
  formState,
  onToggleAdvanced,
  setLabels,
  showAdvanced,
  updateField,
}: {
  formErrors: CreateInstanceFormErrors;
  formState: CreateInstanceFormState;
  onToggleAdvanced: () => void;
  setLabels: (labels: CreateInstanceLabel[]) => void;
  showAdvanced: boolean;
  updateField: (field: CreateInstanceFieldName, value: string) => void;
}) => {
  const instanceIdInputId = useId();

  const toggleAdvanced = (values: readonly unknown[]) => {
    const expanded = values.includes("advanced-options");

    if (expanded !== showAdvanced) {
      onToggleAdvanced();
    }
  };

  const changeInstanceId = (value: string) => {
    updateField("instanceId", value);
  };

  return (
    <Accordion
      multiple={true}
      onValueChange={toggleAdvanced}
      presentation="separated"
      value={showAdvanced ? ["advanced-options"] : []}
    >
      <AccordionItem value="advanced-options">
        <AccordionTrigger presentation="spacious">
          {showAdvanced ? "Hide" : "Show"} advanced options
        </AccordionTrigger>
        <AccordionContent presentation="stacked">
          <div className="space-y-2">
            <label className="text-sm" htmlFor={instanceIdInputId}>
              Instance ID (optional)
            </label>
            <Input
              aria-describedby={`${instanceIdInputId}-help${
                isNonEmptyString(formErrors.instanceId)
                  ? ` ${instanceIdInputId}-error`
                  : ""
              }`}
              aria-invalid={
                isNonEmptyString(formErrors.instanceId) ? true : undefined
              }
              id={instanceIdInputId}
              onValueChange={changeInstanceId}
              placeholder="Auto-generated if left blank"
              value={formState.instanceId}
            />
            <p
              className="text-xs text-muted-foreground"
              id={`${instanceIdInputId}-help`}
            >
              Must start with a letter, may contain letters, digits, hyphens,
              and underscores.
            </p>
            {isNonEmptyString(formErrors.instanceId) ? (
              <p
                className="text-sm text-destructive"
                id={`${instanceIdInputId}-error`}
                role="alert"
              >
                {formErrors.instanceId}
              </p>
            ) : null}
          </div>
          <LabelsEditor
            error={formErrors.labels}
            labels={formState.labels}
            onChange={setLabels}
            rowErrors={formErrors.labelRows}
          />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
};

export const CreateInstanceInlineNotice = ({
  notice,
}: {
  notice: InlineNotice | null;
}) => {
  if (!notice) {
    return null;
  }

  return (
    <div
      aria-live={notice.variant === "success" ? "polite" : "assertive"}
      className={cn(
        "rounded-md px-3 py-2 text-sm",
        notice.variant === "success"
          ? "bg-positive-500/10 text-positive-700 dark:text-positive-300"
          : "bg-destructive/10 text-destructive"
      )}
      role={notice.variant === "success" ? "status" : "alert"}
    >
      {notice.message}
    </div>
  );
};

export const CreateInstanceActions = ({
  canCreate,
  handleCreate,
  handleTestConnection,
  isPending,
  isTesting,
}: {
  canCreate: boolean;
  handleCreate: () => Promise<void>;
  handleTestConnection: () => Promise<void>;
  isPending: boolean;
  isTesting: boolean;
}) => {
  const createInstanceTestHintId = useId();
  const showCreateDisabledReason = !(canCreate || isPending || isTesting);

  const createButton = (
    <Button
      aria-describedby={canCreate ? undefined : createInstanceTestHintId}
      data-agent-confirm="Creates an instance connection with the current credentials. Ask the person to create it manually."
      disabled={isPending || isTesting || !canCreate}
      focusableWhenDisabled={true}
      onClick={handleAsyncAction(handleCreate)}
    >
      {isPending ? (
        <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
      ) : (
        <Plus className="size-4" />
      )}
      Create instance
    </Button>
  );

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
      <Button
        disabled={isTesting || isPending}
        onClick={handleAsyncAction(handleTestConnection)}
        variant="outline"
      >
        {isTesting ? (
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
        ) : (
          <Unplug className="size-4" />
        )}
        Test connection
      </Button>
      {showCreateDisabledReason ? (
        <Tooltip>
          <TooltipTrigger render={createButton} />
          <TooltipContent>
            Test this connection before creating the instance.
          </TooltipContent>
        </Tooltip>
      ) : (
        createButton
      )}
      {canCreate ? null : (
        <span className="sr-only" id={createInstanceTestHintId}>
          Test this connection before creating the instance.
        </span>
      )}
    </div>
  );
};
