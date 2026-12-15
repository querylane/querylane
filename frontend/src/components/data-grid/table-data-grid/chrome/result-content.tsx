"use client";

import type { DialogRootChangeEventDetails } from "@base-ui/react/dialog";
import { cn } from "cn";
import { CellContextMenu } from "@/components/data-grid/table-data-grid/cell/context-menu";
import type { ContextMenuState } from "@/components/data-grid/table-data-grid/cell/interaction-handlers";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/querylane/overlays/dialog/dialog";
import { DialogTitle } from "@/components/ui/querylane/overlays/dialog/layout";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { RecordDetailDrawerHost } from "../record/detail-host";
import { CellSelectionLiveStatus } from "../selection/live-status";
import type { ResultDataGridChromeProps } from "./result-chrome";
import { ResultDataGridChrome } from "./result-chrome";

const ExpandedDataGridDialog = ({
  chromeProps,
  onOpenChange,
  open,
}: {
  chromeProps: ResultDataGridChromeProps;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) => {
  const handleExpandedOpenChange = (
    nextOpen: boolean,
    eventDetails: DialogRootChangeEventDetails
  ) => {
    if (
      !nextOpen &&
      eventDetails.reason === "escape-key" &&
      eventDetails.event?.defaultPrevented
    ) {
      eventDetails.cancel();

      return;
    }

    onOpenChange(nextOpen);
  };

  const closeExpandedGrid = () => {
    onOpenChange(false);
  };

  return (
    <Dialog onOpenChange={handleExpandedOpenChange} open={open}>
      <DialogContent
        className="!flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] !max-w-[calc(100vw-1rem)] flex-col overflow-hidden sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] sm:!max-w-[calc(100vw-2rem)]"
        data-agent-hidden={true}
        presentation="canvas"
      >
        <DialogTitle className="sr-only">Expanded data grid</DialogTitle>
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <ResultDataGridChrome
            {...chromeProps}
            onToggleExpanded={closeExpandedGrid}
            variant="expanded"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};

const ResultDataGridContent = ({
  chromeProps,
  contextMenu,
  fill,
  isDataGridExpanded,
  name,
  onCloseContextMenu,
  onContextMenuCopyCell,
  onContextMenuCopyRow,
  onContextMenuCopyRowAsSql,
  onDataGridExpandedChange,
  openRowIndex,
  pkColumnSet,
  recordTitle,
  resultColumns,
  rows,
  setOpenRowIndex,
}: {
  chromeProps: ResultDataGridChromeProps;
  contextMenu: ContextMenuState | null;
  fill: boolean;
  isDataGridExpanded: boolean;
  name: string;
  onCloseContextMenu: () => void;
  onContextMenuCopyCell: () => void;
  onContextMenuCopyRow: () => void;
  onContextMenuCopyRowAsSql?: (() => void) | undefined;
  onDataGridExpandedChange: (next: boolean) => void;
  openRowIndex: number | null;
  pkColumnSet: Set<string>;
  recordTitle?: string | undefined;
  resultColumns: TableResultColumn[];
  rows: GridRow[];
  setOpenRowIndex: (next: number | null) => void;
}) => (
  <div
    className={cn(
      "flex h-full flex-col",
      fill ? "min-h-0 flex-1" : "min-h-[480px]"
    )}
    data-agent-hidden={true}
  >
    <CellSelectionLiveStatus
      cellSelectionStore={chromeProps.cellSelectionStore}
    />
    <ResultDataGridChrome {...chromeProps} />
    <ExpandedDataGridDialog
      chromeProps={chromeProps}
      onOpenChange={onDataGridExpandedChange}
      open={isDataGridExpanded}
    />

    {contextMenu ? (
      <CellContextMenu
        left={contextMenu.left}
        onClose={onCloseContextMenu}
        onCopyCell={onContextMenuCopyCell}
        onCopyRow={onContextMenuCopyRow}
        onCopyRowAsSql={onContextMenuCopyRowAsSql}
        returnFocusTo={contextMenu.returnFocusTo}
        top={contextMenu.top}
      />
    ) : null}

    <RecordDetailDrawerHost
      name={name}
      openRowIndex={openRowIndex}
      pkColumnSet={pkColumnSet}
      resultColumns={resultColumns}
      rows={rows}
      setOpenRowIndex={setOpenRowIndex}
      title={recordTitle}
    />
  </div>
);

export { ResultDataGridContent };
