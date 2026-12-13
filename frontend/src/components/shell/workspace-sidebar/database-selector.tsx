"use client";

import { ChevronsUpDown, HardDrive } from "lucide-react";
import {
  Combobox,
  ComboboxTrigger,
} from "@/components/querylane-ui/forms/combobox/combobox";
import { createComboboxItems } from "@/components/querylane-ui/forms/combobox/items";
import {
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
} from "@/components/querylane-ui/forms/combobox/options";
import {
  ComboboxContent,
  ComboboxInput,
} from "@/components/querylane-ui/forms/combobox/popup";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { useDb } from "@/lib/database/context-state";
import type { PostgresDatabase } from "@/lib/database/resource-mappers";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { cn } from "@/lib/utils";

export function SidebarDatabaseSelector() {
  const { databases, navigateToDatabase, queryStates, selectedDatabase } =
    useDb();

  const items = createComboboxItems(databases, {
    getLabel: (database) => database.name,
    getValue: (database) => database.id,
  });

  const databaseError = Boolean(queryStates.databases.error)
    ? normalizeAppUiError(queryStates.databases.error)
    : null;

  return (
    <Combobox
      autoHighlight={true}
      items={items}
      onValueChange={(id) => {
        const database = databases.find((item) => item.id === id);

        if (database) {
          navigateToDatabase(database);
        }
      }}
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
          {databaseError || queryStates.databases.isPending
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
}
