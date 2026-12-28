import { toast } from "@ui-sdk/react/toast";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { summarizeStatement } from "@/features/sql-workbench/display-format";
import type { SqlTab } from "@/features/sql-workbench/workspace/records";
import { useSqlWorkbenchStore } from "@/features/sql-workbench/workspace/store";

const SAVED_NAME_MAX_LENGTH = 60;

const NO_ENTRIES: never[] = [];

const useQueryLibrary = (scope: string, activeTab: SqlTab) => {
  const history = useSqlWorkbenchStore(
    (state) => state.history[scope] ?? NO_ENTRIES
  );

  const savedQueries = useSqlWorkbenchStore(
    (state) => state.savedQueries[scope] ?? NO_ENTRIES
  );

  const store = useSqlWorkbenchStore(
    useShallow((state) => ({
      addTab: state.addTab,
      clearHistory: state.clearHistory,
      deleteSavedQuery: state.deleteSavedQuery,
      openSavedQuery: state.openSavedQuery,
      saveQuery: state.saveQuery,
    }))
  );

  const [historyOpen, setHistoryOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);

  const openStatementInNewTab = (statement: string) => {
    store.addTab(scope, { text: statement });

    setHistoryOpen(false);
  };

  const openSaved = (id: string) => {
    store.openSavedQuery(scope, id);

    setHistoryOpen(false);
  };

  const saveActiveTab = (name: string) => {
    store.saveQuery(scope, {
      name,
      statement: activeTab.text,
      tabId: activeTab.id,
    });

    setSaveOpen(false);

    toast.success("Query saved", { description: name });
  };

  const openHistory = () => {
    setHistoryOpen(true);
  };

  const openSave = () => {
    setSaveOpen(true);
  };

  const clearHistory = () => {
    store.clearHistory(scope);
  };

  const deleteSaved = (id: string) => {
    store.deleteSavedQuery(scope, id);
  };

  return {
    historyCount: history.length,
    openHistory,
    openSave,
    openStatementInNewTab,
    historySheet: {
      history,
      onClearHistory: clearHistory,
      onDeleteSaved: deleteSaved,
      onOpenChange: setHistoryOpen,
      onOpenHistoryEntry: openStatementInNewTab,
      onOpenSaved: openSaved,
      open: historyOpen,
      savedQueries,
    },
    saveDialog: saveOpen
      ? {
          defaultName: summarizeStatement(
            activeTab.text,
            SAVED_NAME_MAX_LENGTH
          ),
          onOpenChange: setSaveOpen,
          onSave: saveActiveTab,
          open: saveOpen,
          statement: activeTab.text,
        }
      : null,
  };
};

export { useQueryLibrary };
