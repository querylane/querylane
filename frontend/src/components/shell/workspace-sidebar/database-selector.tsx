"use client";

import { cn } from "cn";
import { ChevronsUpDown, HardDrive } from "lucide-react";
import { AppInlineError } from "@/components/shell/errors/error-view";
import {
  Combobox,
  ComboboxTrigger,
} from "@/components/ui/querylane/forms/combobox/combobox";
import { createComboboxItems } from "@/components/ui/querylane/forms/combobox/items";
import {
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/querylane/forms/combobox/options";
import {
  ComboboxContent,
  ComboboxInput,
} from "@/components/ui/querylane/forms/combobox/popup";
import { useDb } from "@/lib/database/context-state";
import type { PostgresDatabase } from "@/lib/database/resource-mappers";
import { normalizeAppUiError } from "@/lib/errors/normalize";

export const SidebarDatabaseSelector = () => {
  const { databases, navigateToDatabase, queryStates, selectedDatabase } =
    useDb();

  const items = createComboboxItems(databases, {
    getLabel: (database) => database.name,
    getValue: (database) => database.id,
  });

  const hasDatabaseError = Boolean(queryStates.databases.error);

  const databaseError = hasDatabaseError
    ? normalizeAppUiError(queryStates.databases.error)
    : null;

  const selectDatabase = (id: string | null) => {
    const database = databases.find((item) => item.id === id);

    if (database) {
      navigateToDatabase(database);
    }
  };

  return (
    <Combobox
      autoHighlight={true}
      disabled={queryStates.databases.isSuppressed}
      items={items}
      onValueChange={selectDatabase}
      value={selectedDatabase?.id ?? null}
    >
      <ComboboxTrigger
        aria-label={
          selectedDatabase
            ? `Database: ${selectedDatabase.name}`
            : "Select database"
        }
        presentation="sidebar"
      >
        <HardDrive
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate font-mono font-medium text-(length:--text-caption)",
            selectedDatabase ? "text-foreground" : "text-sidebar-foreground/75"
          )}
        >
          {selectedDatabase?.name ?? "Select database"}
        </span>
        <ChevronsUpDown
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
      </ComboboxTrigger>
      <ComboboxContent>
        <ComboboxInput
          aria-label="Search databases…"
          placeholder="Search databases…"
        />
        {databaseError ? (
          <AppInlineError className="m-2" error={databaseError} />
        ) : null}
        {queryStates.databases.isPending ? (
          <output className="block p-3 text-sm text-muted-foreground">
            Loading databases…
          </output>
        ) : null}
        <ComboboxEmpty>
          {databaseError ||
          queryStates.databases.isPending ||
          queryStates.databases.isSuppressed
            ? null
            : "No databases found"}
        </ComboboxEmpty>
        <ComboboxList aria-label="Databases">
          {(database: PostgresDatabase) => (
            <ComboboxItem key={database.id} value={database.id}>
              <HardDrive
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="min-w-0 truncate text-sm">
                  {database.name}
                </span>
                {database.owner ? (
                  <span className="min-w-0 truncate text-xs text-muted-foreground">
                    owner {database.owner}
                  </span>
                ) : null}
              </div>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
