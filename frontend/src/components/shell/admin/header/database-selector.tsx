import { CommandItem } from "@/components/querylane-ui/overlays/command/results";
import { OverflowAwareText } from "@/components/querylane-ui/overlays/overflow-tooltip";
import { BreadcrumbDropdown } from "@/components/shell/admin/header/breadcrumb/dropdown";
import { PathSeparator } from "@/components/shell/admin/header/breadcrumb/path-separator";
import { getBreadcrumbQueryState } from "@/components/shell/admin/header/breadcrumb/query-state";
import { getDisabledReason } from "@/components/shell/admin/header/connection-status";
import type { useDb } from "@/lib/database/context-state";
import { useCurrentRouteIds } from "@/lib/routes/ids";

export function DatabaseSelector({
  databases,
  hideLeadingSeparatorOnMobile = false,
  navigateToDatabase,
  queryState,
  selectedDatabase,
  selectedInstance,
}: {
  databases: ReturnType<typeof useDb>["databases"];
  hideLeadingSeparatorOnMobile?: boolean;
  navigateToDatabase: ReturnType<typeof useDb>["navigateToDatabase"];
  queryState: ReturnType<typeof useDb>["queryStates"]["databases"];
  selectedDatabase: ReturnType<typeof useDb>["selectedDatabase"];
  selectedInstance: ReturnType<typeof useDb>["selectedInstance"];
}) {
  const { databaseId } = useCurrentRouteIds();

  if (
    !(
      selectedInstance &&
      typeof databaseId === "string" &&
      databaseId.length > 0
    )
  ) {
    return null;
  }

  const breadcrumbState = getBreadcrumbQueryState(queryState);

  return (
    <>
      <PathSeparator
        className={hideLeadingSeparatorOnMobile ? "hidden lg:flex" : undefined}
      />
      <BreadcrumbDropdown
        contentWidth="database"
        disabledReason={getDisabledReason(selectedInstance.status)}
        emptyResourceName="databases"
        label="Database"
        loading={breadcrumbState.loading}
        loadingMessage="Loading databases…"
        placeholder="Select database"
        refreshing={breadcrumbState.refreshing}
        triggerWidth="database"
        value={selectedDatabase?.name ?? null}
        valuePrefix={
          <span className="shrink-0 text-sm font-medium text-muted-foreground">
            Database:
          </span>
        }
      >
        {(close) =>
          databases.map((database) => (
            <CommandItem
              data-checked={selectedDatabase?.id === database.id}
              key={database.id}
              onSelect={() => {
                navigateToDatabase(database);

                close();
              }}
              value={database.name}
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <OverflowAwareText className="min-w-0" presentation="resource">
                  {database.name}
                </OverflowAwareText>
                {database.owner ? (
                  <OverflowAwareText
                    className="min-w-0"
                    presentation="resource-hint"
                  >
                    owner {database.owner}
                  </OverflowAwareText>
                ) : null}
              </div>
            </CommandItem>
          ))
        }
      </BreadcrumbDropdown>
    </>
  );
}
