"use client";

import { toast } from "@ui-sdk/react/toast";
import type { formatSqlText as FormatSqlText } from "@/features/sql-workbench/editor/formatter";
import type { SqlEditorHandle } from "@/features/sql-workbench/editor/handle";
import type { SqlStatement } from "@/features/sql-workbench/editor/statements";
import { resolveRunnableStatements } from "@/features/sql-workbench/editor/statements";

const useWorkbenchEditorActions = ({
  editorRef,
}: {
  editorRef: React.RefObject<SqlEditorHandle | null>;
}) => {
  const currentStatements = () => {
    const target = editorRef.current?.getRunTarget();

    if (!target) {
      return [] satisfies SqlStatement[];
    }

    const statements = resolveRunnableStatements(target);

    if (statements.length === 0) {
      toast.info("Nothing to run", {
        description: "Place the cursor inside a statement or select one.",
      });
    }

    return statements;
  };

  const formatCurrent = async () => {
    let formatSqlText: typeof FormatSqlText;

    try {
      ({ formatSqlText } = await import(
        "@/features/sql-workbench/editor/formatter"
      ));
    } catch {
      toast.error("Could not load the formatter", {
        description: "Check your connection and try formatting again.",
      });

      return;
    }

    const target = editorRef.current?.getRunTarget();

    if (!target || target.text.trim() === "") {
      return;
    }

    const formatted = formatSqlText(target.text);

    if (!formatted.ok) {
      toast.error("Could not format", {
        description:
          "The statement uses syntax the formatter does not understand.",
      });

      return;
    }

    editorRef.current?.replaceText(formatted.text);
  };

  const insertText = (text: string) => {
    editorRef.current?.insertText(text);
  };

  return { currentStatements, formatCurrent, insertText };
};

export { useWorkbenchEditorActions };
