"use client";

import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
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
import { Tabs, TabsContent } from "@/components/ui/querylane/layout/tabs";
import { useSidebar } from "@/components/ui/querylane/sidebar/context";
import { sampleStatement } from "@/features/sql-workbench/catalog/identifiers";
import { SqlCatalogRail } from "@/features/sql-workbench/catalog/rail";
import type { SqlRelation } from "@/features/sql-workbench/catalog/relation";
import { DEFAULT_SCHEMA } from "@/features/sql-workbench/catalog/relation";
import { SqlSchemaSelect } from "@/features/sql-workbench/catalog/schema-select";
import { useWorkbenchEditorActions } from "@/features/sql-workbench/editor/actions";
import { useSqlCompletionNamespace } from "@/features/sql-workbench/editor/completion/use-namespace";
import { SqlEditor } from "@/features/sql-workbench/editor/editor";
import type { SqlEditorHandle } from "@/features/sql-workbench/editor/handle";
import { useSqlValidator } from "@/features/sql-workbench/editor/validation/use-validator";
import { useWorkbenchExecutionActions } from "@/features/sql-workbench/execution/actions";
import type { RowLimit } from "@/features/sql-workbench/execution/row-limit";
import {
  allowedRowLimits,
  DEFAULT_ROW_LIMIT,
} from "@/features/sql-workbench/execution/row-limit";
import { useSqlExecution } from "@/features/sql-workbench/execution/use-execution";
import { SqlSaveQueryDialog } from "@/features/sql-workbench/history/save-dialog";
import { SqlHistorySheet } from "@/features/sql-workbench/history/sheet";
import { useQueryLibrary } from "@/features/sql-workbench/history/use-query-library";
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
import { isNonEmptyString } from "@/lib/value-guards";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const EDITOR_PLACEHOLDER =
  "-- Read-only SQL against this database. ⌘/Ctrl + Enter runs the statement under the cursor.";

const SqlWorkbenchPage = ({
  databaseId,
  instanceId,
}: {
  databaseId: string;
  instanceId: string;
}) => {
  const scope = scopeKey(instanceId, databaseId);
  const workspace = useSqlWorkbenchStore((state) => state.workspaces[scope]);

  const ensureWorkspace = useSqlWorkbenchStore(
    (state) => state.ensureWorkspace
  );

  const materializeWorkspace = function materializeWorkspace() {
    ensureWorkspace(scope);
  };

  useEffect(materializeWorkspace, [ensureWorkspace, scope]);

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
};

const SqlWorkbench = ({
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
}) => {
  const {
    historyCount,
    openHistory,
    openSave,
    openStatementInNewTab,
    historySheet,
    saveDialog,
  } = useQueryLibrary(scope, activeTab);

  const store = useSqlWorkbenchStore(
    useShallow((state) => ({
      addTab: state.addTab,
      closeTab: state.closeTab,
      recordHistory: state.recordHistory,
      setActiveTab: state.setActiveTab,
      updateTabSchema: state.updateTabSchema,
      updateTabText: state.updateTabText,
    }))
  );

  const editorRef = useRef<SqlEditorHandle>(null);
  const { can, workbenchRowLimit } = usePermissions();
  const canReadCatalog = can(Permission.CATALOG_READ);

  const [requestedLimit, setRequestedLimit] =
    useState<RowLimit>(DEFAULT_ROW_LIMIT);

  const limits = allowedRowLimits(workbenchRowLimit);

  const rowLimit = limits.includes(requestedLimit)
    ? requestedLimit
    : (limits.at(-1) ?? DEFAULT_ROW_LIMIT);

  const [resultsTab, setResultsTab] = useState<ResultsTab>("results");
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
      canReadCatalog,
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

  const { currentStatements, formatCurrent, insertText } =
    useWorkbenchEditorActions({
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

  const closeMobileRail = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const insertFromCatalog = (text: string) => {
    insertText(text);

    closeMobileRail();
  };

  const queryRelation = async (relation: SqlRelation) => {
    const statement = sampleStatement(relation);

    const tabId = store.addTab(scope, {
      text: statement,
      title: relation.name,
    });

    setResultsTab("results");

    const run = execution.run(tabId, statement, { rowLimit });

    closeMobileRail();

    await run;
  };

  const selectTab = (tabId: unknown) => {
    if (typeof tabId === "string") {
      store.setActiveTab(scope, tabId);
    }
  };

  const addTab = () => {
    store.addTab(scope);
  };

  const closeTab = (tabId: string) => {
    execution.clear(tabId);

    store.closeTab(scope, tabId);
  };

  const cancelRun = () => {
    execution.cancel(activeTab.id);
  };

  const cancelExplain = () => {
    execution.cancelExplain(activeTab.id);
  };

  const changeSchema = (next: string | undefined) => {
    store.updateTabSchema(scope, activeTab.id, next);
  };

  const changeText = (text: string) => {
    store.updateTabText(scope, activeTab.id, text);
  };

  const handleFormat = handleAsyncAction(formatCurrent);
  const handleRun = handleAsyncAction(runCurrent);
  const handleRunAll = handleAsyncAction(runAll);

  const readOnlySchema = isNonEmptyString(activeTab.defaultSchema) ? (
    <span className="max-w-40 truncate text-xs text-muted-foreground">
      Default schema: {activeTab.defaultSchema}
    </span>
  ) : null;

  return (
    <Tabs
      className="h-full min-h-0 min-w-0 flex-1"
      data-agent-hidden={true}
      onValueChange={selectTab}
      presentation="flush"
      value={activeTab.id}
    >
      <h1 className="sr-only">SQL workbench</h1>
      {canReadCatalog ? (
        <ExplorerSidebarPortal>
          <SqlCatalogRail
            databaseId={databaseId}
            defaultSchema={activeTab.defaultSchema ?? DEFAULT_SCHEMA}
            instanceId={instanceId}
            onInsert={insertFromCatalog}
            onQueryRelation={handleAsyncAction(queryRelation)}
          />
        </ExplorerSidebarPortal>
      ) : null}
      <SqlTabStrip
        activeTabId={activeTab.id}
        onAdd={addTab}
        onClose={closeTab}
        runningTabIds={runningTabIds}
        tabs={tabs}
      />
      <TabsContent
        className="flex min-h-0 flex-1 flex-col"
        value={activeTab.id}
      >
        <SqlWorkbenchToolbar
          canRun={activeTab.text.trim().length > 0}
          historyCount={historyCount}
          isExplaining={isExplaining}
          isRunning={isRunning}
          onCancel={cancelRun}
          onCancelExplain={cancelExplain}
          onExample={openStatementInNewTab}
          onExplain={handleAsyncAction(explain)}
          onFormat={handleFormat}
          onOpenHistory={openHistory}
          onRowLimitChange={setRequestedLimit}
          onRun={handleRun}
          onRunAll={handleRunAll}
          onSave={openSave}
          rowLimit={rowLimit}
          schemaSelect={
            canReadCatalog ? (
              <Field className="contents *:w-auto" name="default-schema">
                <FieldLabel className="sr-only">Default schema</FieldLabel>
                <FieldDescription className="sr-only">
                  Resolve unqualified table names in this SQL tab.
                </FieldDescription>
                <SqlSchemaSelect
                  databaseId={databaseId}
                  instanceId={instanceId}
                  key={activeTab.id}
                  onChange={changeSchema}
                  value={activeTab.defaultSchema}
                />
              </Field>
            ) : (
              readOnlySchema
            )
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
                onChange={changeText}
                onFormat={handleFormat}
                onRunAll={handleRunAll}
                onRunCurrent={handleRun}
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
      <SqlHistorySheet {...historySheet} />
      {saveDialog ? <SqlSaveQueryDialog {...saveDialog} /> : null}
    </Tabs>
  );
};

export { SqlWorkbenchPage };
