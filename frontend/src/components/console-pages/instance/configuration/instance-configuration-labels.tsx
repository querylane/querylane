"use client";

import type { ChangeSource } from "@ui-sdk/core";
import { Plus } from "lucide-react";

import { useId } from "react";
import {
  createLabelEntry,
  type InstanceLabelEntry,
} from "@/components/console-pages/instance/configuration/instance-config-model";
import { InstanceLabelRow } from "@/components/resource-controls/instance-label-row";
import { Button } from "@/components/ui/buttons/button";
import { unassignedLabelMessages } from "@/features/new-instance/label-errors";

const EMPTY_LABEL_ERRORS: Record<string, string[]> = {};

export function InstanceConfigurationLabels({
  error,
  rowErrors = EMPTY_LABEL_ERRORS,
  isConfigManaged,
  labels,
  onChange,
}: {
  error?: string | undefined;
  rowErrors?: Record<string, string[]> | undefined;
  isConfigManaged: boolean;
  labels: InstanceLabelEntry[];
  onChange: (labels: InstanceLabelEntry[], source?: ChangeSource) => unknown;
}) {
  const errorId = useId();
  const generalMessages = unassignedLabelMessages(error, rowErrors);

  return (
    <div className="mt-6 space-y-3 border-t pt-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-medium">Labels</h2>
          <p className="text-xs text-muted-foreground">
            Key-value pairs for organizing and filtering instances.
          </p>
        </div>
        {isConfigManaged ? null : (
          <Button
            data-instance-config-field={
              labels.length === 0 ? "labels" : undefined
            }
            onClick={(_event, details) => {
              onChange([...labels, createLabelEntry()], details.source);
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            <Plus className="size-3" />
            Add label
          </Button>
        )}
      </div>
      {labels.length > 0 ? (
        <div className="space-y-2">
          {labels.map((label, index) => (
            <InstanceLabelRow
              configurationField="labels"
              disabled={isConfigManaged}
              errorId={`${errorId}-${label.id}`}
              index={index}
              key={label.id}
              label={label}
              messages={rowErrors[label.id]}
              onChange={(updated, source) =>
                onChange(
                  labels.map((entry) =>
                    entry.id === label.id ? updated : entry
                  ),
                  source
                )
              }
              onRemove={
                isConfigManaged
                  ? undefined
                  : (source) => {
                      onChange(
                        labels.filter((entry) => entry.id !== label.id),
                        source
                      );
                    }
              }
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No labels configured.</p>
      )}
      {generalMessages.length > 0 ? (
        <p
          className="text-xs whitespace-pre-line text-destructive"
          id={errorId}
          role="alert"
        >
          {generalMessages.join("\n")}
        </p>
      ) : null}
    </div>
  );
}
