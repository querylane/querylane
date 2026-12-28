import { cn } from "cn";
import { useState } from "react";
import {
  JSON_TITLE_MAX_LENGTH,
  maybeFormatPrettyJson,
  truncateForAttribute,
} from "@/components/data-grid/table-data-grid/value/preview-format";
import { Button } from "@/components/ui/querylane/buttons/button";
import { isNonEmptyString } from "@/lib/value-guards";

const ExpandedJsonPreview = ({ raw }: { raw: string }) => {
  const pretty = maybeFormatPrettyJson(raw);
  const [mode, setMode] = useState<"raw" | "pretty">("pretty");

  const display =
    mode === "pretty" && typeof pretty === "string" && pretty.length > 0
      ? pretty
      : raw;

  const title = truncateForAttribute(raw, JSON_TITLE_MAX_LENGTH);

  const togglePreviewMode = () => {
    setMode(mode === "pretty" ? "raw" : "pretty");
  };

  return (
    <span className="flex min-w-0 flex-1 items-start gap-2">
      <code
        className={cn(
          "min-w-0 flex-1 font-mono text-xs text-permission-600 dark:text-permission-400",
          mode === "pretty" && typeof pretty === "string" && pretty.length > 0
            ? "max-h-20 overflow-auto text-left whitespace-pre"
            : "truncate whitespace-nowrap"
        )}
        title={title}
      >
        {display}
      </code>
      {isNonEmptyString(pretty) ? (
        <Button
          className="h-5"
          onClick={togglePreviewMode}
          presentation="preview-mode"
          size="xs"
          type="button"
          variant="ghost"
        >
          {mode === "pretty" ? "Raw" : "Pretty"}
        </Button>
      ) : null}
    </span>
  );
};

export { ExpandedJsonPreview };
