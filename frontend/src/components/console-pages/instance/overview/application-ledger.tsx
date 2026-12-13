import {
  CONNECTION_STATES,
  MAX_APPLICATION_ROWS,
} from "@/components/console-pages/instance/overview/connection-metrics";
import {
  StateLegend,
  Swatch,
} from "@/components/console-pages/instance/overview/state-legend";
import { ListCells } from "@/components/list-view/list-cells";
import { ListSortHeader } from "@/components/list-view/list-sort-header";
import {
  TableCell,
  TableHead,
  TableRow,
} from "@/components/querylane-ui/tables/cells";
import {
  Table,
  TableBody,
  TableFooter,
  TableHeader,
} from "@/components/querylane-ui/tables/table";
import type { ListColumnOption } from "@/lib/lists/column-options";
import { useListColumnSelection, useListSorting } from "@/lib/lists/columns";
import { type ListSort, listSortDirection } from "@/lib/lists/layout";
import { sortListRows } from "@/lib/lists/sort";
import { cn } from "@/lib/utils";
import type {
  ApplicationConnections,
  ConnectionActivityHealth,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

const UNNAMED_APPLICATION = "(unnamed)";

const LEDGER_COLUMNS = [
  { id: "application", label: "Application", required: true },
  ...CONNECTION_STATES.map((state) => ({ id: state.key, label: state.label })),
  { id: "total", label: "Total" },
] satisfies ListColumnOption[];

function ApplicationLabel({ name }: { name: string }) {
  if (name === UNNAMED_APPLICATION) {
    return (
      <span
        className="block truncate text-muted-foreground italic"
        title="Clients that don't set application_name"
      >
        no name set
      </span>
    );
  }

  return (
    <span className="block truncate font-mono" title={name}>
      {name}
    </span>
  );
}

function Count({ bold = false, value }: { bold?: boolean; value: number }) {
  return (
    <span
      className={cn(
        "tabular-nums",
        bold && "font-medium",
        value === 0 && "text-muted-foreground/50"
      )}
    >
      {value}
    </span>
  );
}

function LedgerHeader({
  order,
  sortState,
}: {
  order: readonly string[];
  sortState: { sorting: ListSort[]; setSorting: (next: ListSort[]) => void };
}) {
  return (
    <TableHeader>
      <TableRow presentation="static">
        {order.map((id) => {
          const state = CONNECTION_STATES.find(
            (candidate) => candidate.key === id
          );

          const label =
            LEDGER_COLUMNS.find((column) => column.id === id)?.label ?? id;

          return (
            <TableHead
              aria-label={label}
              aria-sort={listSortDirection(id, sortState.sorting)}
              className="h-7"
              key={id}
              presentation={
                id === "application" ? "connection-leading" : "connection"
              }
            >
              <ListSortHeader id={id} label={label} {...sortState}>
                {state ? <Swatch className={state.className} /> : label}
              </ListSortHeader>
            </TableHead>
          );
        })}
      </TableRow>
    </TableHeader>
  );
}

function LedgerRow({
  app,
  order,
}: {
  app: ApplicationConnections;
  order: readonly string[];
}) {
  return (
    <TableRow>
      <ListCells
        cells={{
          application: (
            <TableCell
              className="w-full max-w-0"
              presentation="connection-name"
            >
              <ApplicationLabel name={app.applicationName} />
            </TableCell>
          ),
          ...Object.fromEntries(
            CONNECTION_STATES.map((state) => [
              state.key,
              <TableCell
                className="w-9 text-right"
                key={state.key}
                presentation="connection-value"
              >
                <Count value={app[state.key]} />
              </TableCell>,
            ])
          ),
          total: (
            <TableCell
              className="w-9 text-right"
              presentation="connection-total"
            >
              <Count bold={true} value={app.totalConnections} />
            </TableCell>
          ),
        }}
        order={order}
      />
    </TableRow>
  );
}

function LedgerFooter({
  activity,
  order,
}: {
  activity: ConnectionActivityHealth;
  order: readonly string[];
}) {
  return (
    <TableFooter presentation="transparent">
      <TableRow presentation="static">
        <ListCells
          cells={{
            application: (
              <TableCell presentation="connection-name">Total</TableCell>
            ),
            ...Object.fromEntries(
              CONNECTION_STATES.map((state) => [
                state.key,
                <TableCell
                  className="w-9 text-right"
                  key={state.key}
                  presentation="connection-value-summary"
                >
                  <Count bold={true} value={activity[state.key]} />
                </TableCell>,
              ])
            ),
            total: (
              <TableCell
                className="w-9 text-right"
                presentation="connection-total-summary"
              >
                <Count bold={true} value={activity.totalConnections} />
              </TableCell>
            ),
          }}
          order={order}
        />
      </TableRow>
    </TableFooter>
  );
}

function ApplicationBreakdown({
  activity,
}: {
  activity: ConnectionActivityHealth;
}) {
  const columnSelection = useListColumnSelection(
    "instance-applications",
    LEDGER_COLUMNS
  );

  const visible = new Set(columnSelection.visibleIds);

  const sortState = useListSorting(
    "instance-applications",
    LEDGER_COLUMNS.map((column) => column.id)
  );

  const shown = sortListRows(activity.byApplication, sortState.sorting, {
    application: (row) => row.applicationName,
    total: (row) => row.totalConnections,
    ...Object.fromEntries(
      CONNECTION_STATES.map((state) => [
        state.key,
        (row: ApplicationConnections) => row[state.key],
      ])
    ),
  }).slice(0, MAX_APPLICATION_ROWS);

  return (
    <>
      <StateLegend visible={visible} />
      <Table presentation="compact">
        <LedgerHeader
          order={columnSelection.visibleIds}
          sortState={sortState}
        />
        <TableBody>
          {shown.length === 0 ? (
            <TableRow presentation="static">
              <TableCell
                className="text-center"
                colSpan={columnSelection.visibleIds.length}
                presentation="empty"
              >
                No client connections right now.
              </TableCell>
            </TableRow>
          ) : (
            shown.map((app) => (
              <LedgerRow
                app={app}
                key={app.applicationName}
                order={columnSelection.visibleIds}
              />
            ))
          )}
        </TableBody>

        {shown.length > 1 ? (
          <LedgerFooter
            activity={activity}
            order={columnSelection.visibleIds}
          />
        ) : null}
      </Table>
    </>
  );
}

export { ApplicationBreakdown };
