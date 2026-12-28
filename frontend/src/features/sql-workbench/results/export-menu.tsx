"use client";

import { toast } from "@ui-sdk/react/toast";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/buttons/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/overlays/dropdown-menu/dropdown-menu";
import { DropdownMenuItem } from "@/components/ui/overlays/dropdown-menu/items";
import { resultColumnKeys } from "@/features/data-explorer/table-data/export/columns";
import type { ExportFormat } from "@/features/data-explorer/table-data/export/file-details";
import { buildExport } from "@/features/data-explorer/table-data/export/selection-formatters";
import { formatCount } from "@/features/sql-workbench/display-format";
import type { SqlExecution } from "@/features/sql-workbench/execution/use-execution";
import { QUERY_RESULT_RESOURCE_NAME } from "@/features/sql-workbench/results/resource";
import { downloadBlob } from "@/lib/download-blob";

const exportExecution = (
  execution: SqlExecution,
  exportFormat: ExportFormat
) => {
  const keys = resultColumnKeys(execution.columns);

  const result = buildExport({
    columns: execution.columns,
    exportFormat,
    resourceName: QUERY_RESULT_RESOURCE_NAME,
    rows: execution.rows.map((row) => ({
      cells: new Map(keys.map((key, index) => [key, row.values[index]])),
    })),
  });

  if (!result.ok) {
    toast.error("Export skipped", {
      description: `${formatCount(result.truncatedRowCount)} rows contain values the server shortened for display. Narrow the query to export them intact.`,
    });

    return;
  }

  downloadBlob(
    result.payload.filename,
    result.payload.contents,
    result.payload.mimeType
  );
};

const ExportOption = ({
  execution,
  format,
  label,
}: {
  execution: SqlExecution;
  format: ExportFormat;
  label: string;
}) => {
  const download = () => {
    exportExecution(execution, format);
  };

  return <DropdownMenuItem onClick={download}>{label}</DropdownMenuItem>;
};

const ExportMenu = ({ execution }: { execution: SqlExecution }) => {
  const disabled =
    execution.status !== "success" || execution.rows.length === 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button disabled={disabled} size="xs" type="button" variant="ghost">
            <Download aria-hidden="true" className="size-3.5" />
            Export
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <ExportOption execution={execution} format="csv" label="CSV" />
        <ExportOption execution={execution} format="json" label="JSON" />
        <ExportOption execution={execution} format="sql" label="SQL inserts" />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export { ExportMenu };
