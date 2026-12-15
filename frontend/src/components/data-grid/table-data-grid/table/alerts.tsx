"use client";

import { AppInlineError } from "@/components/shell/errors/error-view";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { Button } from "@/components/ui/querylane/buttons/button";
import { normalizeAppUiError } from "@/lib/errors/normalize";

const TableDataGridAlerts = ({
  hasStaleRows,
  invalidFilterRules,
  onClearFilters,
  onRetry,
  queryError,
}: {
  hasStaleRows: boolean;
  invalidFilterRules: {
    id: string;
    message: string;
  }[];
  onClearFilters: () => void;
  onRetry: () => Promise<unknown> | undefined;
  queryError: Error | null;
}) => {
  if (queryError) {
    return (
      <div className="space-y-2">
        <AppInlineError
          error={normalizeAppUiError(queryError, {
            action: "read_rows",
            area: "data-explorer.table-data-grid.rows",
            endpoint: "ReadRows",
            source: "query",
            surface: "inline",
          })}
          onRetry={onRetry}
          retryLabel="Retry"
        />
        {hasStaleRows ? (
          <output className="block text-xs text-muted-foreground">
            Showing the last loaded rows until retry succeeds.
          </output>
        ) : null}
      </div>
    );
  }

  if (invalidFilterRules.length > 0) {
    return (
      <Alert variant="destructive">
        <AlertTitle>
          <h2>Filter not applied</h2>
        </AlertTitle>
        <AlertDescription>
          <ul className="list-disc space-y-1 pl-4">
            {invalidFilterRules.map((rule) => (
              <li key={rule.id}>{rule.message}</li>
            ))}
          </ul>
          <Button
            className="mt-2"
            onClick={onClearFilters}
            size="sm"
            type="button"
            variant="outline"
          >
            Clear filters
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return null;
};

export { TableDataGridAlerts };
