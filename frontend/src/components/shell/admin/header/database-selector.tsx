import { BreadcrumbDropdown } from "@/components/shell/admin/header/breadcrumb/dropdown";
import { PathSeparator } from "@/components/shell/admin/header/breadcrumb/path-separator";
import { getBreadcrumbQueryState } from "@/components/shell/admin/header/breadcrumb/query-state";
import { getDisabledReason } from "@/components/shell/admin/header/connection-status";
import { CommandItem } from "@/components/ui/querylane/overlays/command/results";
import { OverflowAwareText } from "@/components/ui/querylane/overlays/overflow-tooltip";
import { usePermissions } from "@/hooks/api/console";
import type { useDb } from "@/lib/database/context-state";
import { useCurrentRouteIds } from "@/lib/routes/ids";
import { isNonEmptyString } from "@/lib/value-guards";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const getDatabaseDisabledReason = (
  queryState: ReturnType<typeof useDb>["queryStates"]["databases"],
  status: ReturnType<typeof useDb>["instances"][number]["status"] | undefined
) => {
  if (queryState.status === "error" && !queryState.hasData) {
    return "Could not load databases.";
  }

  return queryState.isSuppressed ? getDisabledReason(status) : null;
};

export const DatabaseSelector = ({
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
}) => {
  const { databaseId } = useCurrentRouteIds();
  const { unavailableReason } = usePermissions();

  if (!isNonEmptyString(databaseId)) {
    return null;
  }

  const breadcrumbState = getBreadcrumbQueryState(queryState);

  const disabledReason =
    unavailableReason(Permission.CATALOG_READ, "Browsing databases") ??
    getDatabaseDisabledReason(queryState, selectedInstance?.status);

  return (
    <>
      <PathSeparator
        className={hideLeadingSeparatorOnMobile ? "hidden lg:flex" : undefined}
      />
      <BreadcrumbDropdown
        contentWidth="database"
        disabledReason={disabledReason}
        emptyResourceName="databases"
        label="Database"
        loading={breadcrumbState.loading}
        loadingMessage="Loading databases…"
        placeholder="Select database"
        refreshing={breadcrumbState.refreshing}
        triggerWidth="database"
        value={selectedDatabase?.name ?? databaseId}
        valuePrefix={
          <span className="shrink-0 text-sm font-medium text-muted-foreground">
            Database:
          </span>
        }
      >
        {(close) =>
          databases.map((database) => {
            const selectDatabase = () => {
              navigateToDatabase(database);

              close();
            };

            return (
              <CommandItem
                data-checked={selectedDatabase?.id === database.id}
                key={database.id}
                onSelect={selectDatabase}
                value={database.name}
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <OverflowAwareText
                    className="min-w-0"
                    presentation="resource"
                  >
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
            );
          })
        }
      </BreadcrumbDropdown>
    </>
  );
};
