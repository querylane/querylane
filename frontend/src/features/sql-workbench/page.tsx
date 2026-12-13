"use client";

import { toast } from "@ui-sdk/react/toast";
import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { Tabs, TabsContent } from "@/components/querylane-ui/layout/tabs";
import { useSidebar } from "@/components/querylane-ui/sidebar/context";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/forms/field/field";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/layout/resizable";
import { sampleStatement } from "@/features/sql-workbench/catalog/identifiers";
import { SqlCatalogRail } from "@/features/sql-workbench/catalog/rail";
import {
  DEFAULT_SCHEMA,
  type SqlRelation,
} from "@/features/sql-workbench/catalog/relation";
import { SqlSchemaSelect } from "@/features/sql-workbench/catalog/schema-select";
import { summarizeStatement } from "@/features/sql-workbench/display-format";
import { useWorkbenchEditorActions } from "@/features/sql-workbench/editor/actions";
import { useSqlCompletionNamespace } from "@/features/sql-workbench/editor/completion/use-namespace";
import { SqlEditor } from "@/features/sql-workbench/editor/editor";
import type { SqlEditorHandle } from "@/features/sql-workbench/editor/handle";
import { useSqlValidator } from "@/features/sql-workbench/editor/validation/use-validator";
import { useWorkbenchExecutionActions } from "@/features/sql-workbench/execution/actions";
import {
  allowedRowLimits,
  DEFAULT_ROW_LIMIT,
  type RowLimit,
} from "@/features/sql-workbench/execution/row-limit";
import { useSqlExecution } from "@/features/sql-workbench/execution/use-execution";
import { SqlSaveQueryDialog } from "@/features/sql-workbench/history/save-dialog";
import { SqlHistorySheet } from "@/features/sql-workbench/history/sheet";
import type { ResultsTab } from "@/features/sql-workbench/results/active-tab";
import { SqlResultsPane } from "@/features/sql-workbench/results/pane";
import { SqlWorkbenchToolbar } from "@/features/sql-workbench/toolbar";
import type { SqlTab } from "@/features/sql-workbench/workspace/records";
import {
  scopeKey,
  useSqlWorkbenchStore,
} from "@/features/sql-workbench/workspace/store";
import { SqlTabStrip } from "@/features/sql-workbench/workspace/tab-strip";
import { usePermissions } from "@/hooks/api/console";
import { ExplorerSidebarPortal } from "@/lib/explorer/sidebar-slot";
import { handleAsyncAction } from "@/lib/ui-action";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const EDITOR_PLACEHOLDER =
  "-- Read-only SQL against this database. ⌘/Ctrl + Enter runs the statement under the cursor.";

const SAVED_NAME_MAX_LENGTH = 60;

const NO_ENTRIES: never[] = [];

function SqlWorkbenchPage({
  databaseId,
  instanceId,
}: {
  databaseId: string;
  instanceId: string;
}) {
  const scope = scopeKey(instanceId, databaseId);
  const workspace = useSqlWorkbenchStore((state) => state.workspaces[scope]);

  const ensureWorkspace = useSqlWorkbenchStore(
    (state) => state.ensureWorkspace
  );

  useEffect(
    function materializeWorkspace() {
      ensureWorkspace(scope);
    },
    [ensureWorkspace, scope]
  );

  const activeTab = workspace?.tabs.find(
    (tab) => tab.id === workspace.activeTabId
  );

  if (!(workspace && activeTab)) {
    return <div aria-busy="true" className="flex-1" />;
  }

  return (
    <SqlWorkbench
      activeTab={activeTab}
      databaseId={databaseId}
      instanceId={instanceId}
      key={scope}
      scope={scope}
      tabs={workspace.tabs}
    />
  );
}

function SqlWorkbench({
  activeTab,
  databaseId,
  instanceId,
  scope,
  tabs,
}: {
  activeTab: SqlTab;
  databaseId: string;
  instanceId: string;
  scope: string;
  tabs: SqlTab[];
}) {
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
      closeTab: state.closeTab,
      deleteSavedQuery: state.deleteSavedQuery,
      openSavedQuery: state.openSavedQuery,
      recordHistory: state.recordHistory,
      saveQuery: state.saveQuery,
      setActiveTab: state.setActiveTab,
      updateTabSchema: state.updateTabSchema,
      updateTabText: state.updateTabText,
    }))
  );

  const editorRef = useRef<SqlEditorHandle>(null);
  const { can, workbenchRowLimit } = usePermissions();

  const [requestedLimit, setRequestedLimit] =
    useState<RowLimit>(DEFAULT_ROW_LIMIT);

  const limits = allowedRowLimits(workbenchRowLimit);

  const rowLimit = limits.includes(requestedLimit)
    ? requestedLimit
    : (limits.at(-1) ?? DEFAULT_ROW_LIMIT);

  const [resultsTab, setResultsTab] = useState<ResultsTab>("results");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const { isMobile, setOpenMobile } = useSidebar();

  const execution = useSqlExecution({
    databaseId,
    instanceId,
    onSettled: (event) => {
      store.recordHistory(scope, event);
    },
  });

  const { namespace: schema, scope: completionScope } =
    useSqlCompletionNamespace({
      databaseId,
      defaultSchema: activeTab.defaultSchema,
      instanceId,
      text: activeTab.text,
    });

  const validate = useSqlValidator({
    databaseId,
    defaultSchema: activeTab.defaultSchema,
    instanceId,
  });

  const { currentStatements, formatCurrent } = useWorkbenchEditorActions({
    editorRef,
  });

  const activeExecution = execution.executions[activeTab.id];
  const activeExplain = execution.explains[activeTab.id];
  const isRunning = activeExecution?.status === "running";
  const isExplaining = activeExplain?.status === "running";

  const runningTabIds = new Set(
    Object.entries(execution.executions).flatMap(([tabId, state]) =>
      state.status === "running" ? [tabId] : []
    )
  );

  const { explain, retryActiveExecution, runAll, runCurrent, statementCount } =
    useWorkbenchExecutionActions({
      activeTab,
      currentStatements,
      execution,
      rowLimit,
      setResultsTab,
    });

  function openStatementInNewTab(statement: string) {
    store.addTab(scope, { text: statement });

    setHistoryOpen(false);
  }

  function openSaved(id: string) {
    store.openSavedQuery(scope, id);

    setHistoryOpen(false);
  }

  function closeMobileRail() {
    if (isMobile) {
      setOpenMobile(false);
    }
  }

  function insertFromCatalog(text: string) {
    editorRef.current?.insertText(text);

    closeMobileRail();
  }

  function queryRelation(relation: SqlRelation) {
    const statement = sampleStatement(relation);

    const tabId = store.addTab(scope, {
      text: statement,
      title: relation.name,
    });

    setResultsTab("results");

    handleAsyncAction(() => execution.run(tabId, statement, { rowLimit }))();

    closeMobileRail();
  }

  function saveActiveTab(name: string) {
    store.saveQuery(scope, {
      name,
      statement: activeTab.text,
      tabId: activeTab.id,
    });

    setSaveOpen(false);

    toast.success("Query saved", { description: name });
  }

  return (
    <Tabs
      className="h-full min-h-0 min-w-0 flex-1"
      data-agent-hidden={true}
      onValueChange={(tabId) => {
        if (typeof tabId === "string") {
          store.setActiveTab(scope, tabId);
        }
      }}
      presentation="flush"
      value={activeTab.id}
    >
      <h1 className="sr-only">SQL workbench</h1>
      <ExplorerSidebarPortal>
        <SqlCatalogRail
          databaseId={databaseId}
          defaultSchema={activeTab.defaultSchema ?? DEFAULT_SCHEMA}
          instanceId={instanceId}
          onInsert={insertFromCatalog}
          onQueryRelation={queryRelation}
        />
      </ExplorerSidebarPortal>
      <SqlTabStrip
        activeTabId={activeTab.id}
        onAdd={() => {
          store.addTab(scope);
        }}
        onClose={(tabId) => {
          execution.clear(tabId);

          store.closeTab(scope, tabId);
        }}
        runningTabIds={runningTabIds}
        tabs={tabs}
      />
      <TabsContent
        className="flex min-h-0 flex-1 flex-col"
        value={activeTab.id}
      >
        <SqlWorkbenchToolbar
          canRun={activeTab.text.trim().length > 0}
          historyCount={history.length}
          isExplaining={isExplaining}
          isRunning={isRunning}
          onCancel={() => {
            execution.cancel(activeTab.id);
          }}
          onCancelExplain={() => {
            execution.cancelExplain(activeTab.id);
          }}
          onExample={openStatementInNewTab}
          onExplain={handleAsyncAction(explain)}
          onFormat={handleAsyncAction(formatCurrent)}
          onOpenHistory={() => {
            setHistoryOpen(true);
          }}
          onRowLimitChange={setRequestedLimit}
          onRun={handleAsyncAction(runCurrent)}
          onRunAll={handleAsyncAction(runAll)}
          onSave={() => {
            setSaveOpen(true);
          }}
          rowLimit={rowLimit}
          schemaSelect={
            <Field className="contents *:w-auto" name="default-schema">
              <FieldLabel className="sr-only">Default schema</FieldLabel>
              <FieldDescription className="sr-only">
                Resolve unqualified table names in this SQL tab.
              </FieldDescription>
              <SqlSchemaSelect
                databaseId={databaseId}
                instanceId={instanceId}
                key={activeTab.id}
                onChange={(next) => {
                  store.updateTabSchema(scope, activeTab.id, next);
                }}
                value={activeTab.defaultSchema}
              />
            </Field>
          }
          statementCount={statementCount}
        />
        <ResizablePanelGroup className="min-h-0 flex-1" orientation="vertical">
          <ResizablePanel defaultSize={42} minSize={15}>
            <div className="flex h-full min-h-0 flex-col">
              <SqlEditor
                ariaLabel={`SQL editor, ${activeTab.title}`}
                completionScope={completionScope}
                defaultSchema={activeTab.defaultSchema}
                key={activeTab.id}
                onChange={(text) => {
                  store.updateTabText(scope, activeTab.id, text);
                }}
                onFormat={handleAsyncAction(formatCurrent)}
                onRunAll={handleAsyncAction(runAll)}
                onRunCurrent={handleAsyncAction(runCurrent)}
                placeholder={EDITOR_PLACEHOLDER}
                ref={editorRef}
                schema={schema}
                validate={can(Permission.SQL_VALIDATE) ? validate : undefined}
                value={activeTab.text}
              />
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle={true} />
          <ResizablePanel defaultSize={58} minSize={20}>
            <SqlResultsPane
              activeTab={resultsTab}
              execution={activeExecution}
              explain={activeExplain}
              onRetry={retryActiveExecution}
              onTabChange={setResultsTab}
            />
          </ResizablePanel>
        </ResizablePanelGroup>
      </TabsContent>
      <SqlHistorySheet
        history={history}
        onClearHistory={() => {
          store.clearHistory(scope);
        }}
        onDeleteSaved={(id) => {
          store.deleteSavedQuery(scope, id);
        }}
        onOpenChange={setHistoryOpen}
        onOpenHistoryEntry={openStatementInNewTab}
        onOpenSaved={openSaved}
        open={historyOpen}
        savedQueries={savedQueries}
      />
      {saveOpen ? (
        <SqlSaveQueryDialog
          defaultName={summarizeStatement(
            activeTab.text,
            SAVED_NAME_MAX_LENGTH
          )}
          onOpenChange={setSaveOpen}
          onSave={saveActiveTab}
          open={saveOpen}
          statement={activeTab.text}
        />
      ) : null}
    </Tabs>
  );
}

export { SqlWorkbenchPage };
