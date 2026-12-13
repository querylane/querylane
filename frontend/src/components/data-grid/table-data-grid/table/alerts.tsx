"use client";

import { Button } from "@/components/querylane-ui/buttons/button";
import { AppInlineError } from "@/components/shell/errors/error-view";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { normalizeAppUiError } from "@/lib/errors/normalize";

function TableDataGridAlerts({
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
}) {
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
          <p className="text-xs text-muted-foreground" role="status">
            Showing the last loaded rows until retry succeeds.
          </p>
        ) : null}
      </div>
    );
  }

  if (invalidFilterRules.length > 0) {
    return (
      <Alert variant="destructive">
        <AlertTitle aria-level={2} role="heading">
          Filter not applied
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
}

export { TableDataGridAlerts };
