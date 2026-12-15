import { toast } from "@ui-sdk/react/toast";
import { en } from "zod/locales";
import type { ZodMiniType } from "zod/mini";
import { z } from "zod/mini";
import type { PersistStorage, StorageValue } from "zustand/middleware";
import type { SqlWorkbenchState } from "@/features/sql-workbench/workspace/records";

z.config(en());

type PersistedSqlWorkbench = Pick<
  SqlWorkbenchState,
  "history" | "savedQueries" | "workspaces"
>;

const sqlTabSchema = z.object({
  createdAt: z.number(),
  defaultSchema: z.optional(z.string()),
  id: z.string().check(z.minLength(1)),
  savedQueryId: z.optional(z.string()),
  text: z.string(),
  title: z.string(),
});

const sqlWorkspaceSchema = z
  .object({
    activeTabId: z.string().check(z.minLength(1)),
    nextTabNumber: z.int().check(z.gt(0)),
    tabs: z.array(sqlTabSchema).check(z.minLength(1)),
  })
  .check(
    z.refine(
      (workspace) =>
        workspace.tabs.some((tab) => tab.id === workspace.activeTabId),
      {
        error: "The active SQL tab is missing",
      }
    )
  );

const persistedWorkbenchSchema: ZodMiniType<PersistedSqlWorkbench> = z.object({
  history: z.record(
    z.string(),
    z.array(
      z.object({
        durationMs: z.number().check(z.gte(0)),
        errorSummary: z.optional(z.string()),
        id: z.string().check(z.minLength(1)),
        rowCount: z.optional(z.number().check(z.gte(0))),
        startedAt: z.number(),
        statement: z.string(),
        status: z.enum(["ok", "error", "cancelled"]),
      })
    )
  ),
  savedQueries: z.record(
    z.string(),
    z.array(
      z.object({
        createdAt: z.number(),
        id: z.string().check(z.minLength(1)),
        name: z.string(),
        statement: z.string(),
        updatedAt: z.number(),
      })
    )
  ),
  workspaces: z.record(z.string(), sqlWorkspaceSchema),
});

const storedWorkbenchSchema = z.object({
  state: persistedWorkbenchSchema,
  version: z.optional(z.int().check(z.gte(0))),
});

const STORAGE_KEY = "querylane.sql-workbench.v1";

const PERSIST_DELAY_MS = 250;

const debouncedLocalStorage = () => {
  let recoveryWriteBlocked = false;

  let pending:
    | { name: string; value: StorageValue<PersistedSqlWorkbench> }
    | undefined;

  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    clearTimeout(timer);

    if (recoveryWriteBlocked) {
      pending = undefined;

      reportInMemorySqlWork();

      return;
    }

    if (pending) {
      localStorage.setItem(pending.name, JSON.stringify(pending.value));

      pending = undefined;
    }
  };

  if (typeof globalThis !== "undefined") {
    globalThis.addEventListener("pagehide", flush);
  }

  return {
    getItem: (name) => {
      const raw = localStorage.getItem(name);

      if (raw === null) {
        recoveryWriteBlocked = false;

        return null;
      }

      try {
        const parsed: unknown = JSON.parse(raw);
        const { state, version } = storedWorkbenchSchema.parse(parsed);

        recoveryWriteBlocked = false;

        return version === undefined ? { state } : { state, version };
      } catch (error) {
        recoveryWriteBlocked = true;

        localStorage.setItem(`${name}.recovery`, raw);

        recoveryWriteBlocked = false;

        throw error;
      }
    },
    removeItem: (name) => {
      pending = undefined;

      clearTimeout(timer);

      localStorage.removeItem(name);

      recoveryWriteBlocked = false;
    },
    setItem: (name, value) => {
      if (recoveryWriteBlocked) {
        reportInMemorySqlWork();

        return;
      }

      pending = { name, value };

      clearTimeout(timer);

      timer = setTimeout(flush, PERSIST_DELAY_MS);
    },
  } satisfies PersistStorage<PersistedSqlWorkbench>;
};

const reportInMemorySqlWork = () => {
  toast.error("SQL changes are only stored in memory", {
    id: "sql-workbench-recovery-blocked",
    duration: Number.POSITIVE_INFINITY,
    description:
      "Keep this tab open and copy your SQL elsewhere. Browser storage could not keep a recovery copy.",
  });
};

export type { PersistedSqlWorkbench };

export { debouncedLocalStorage, STORAGE_KEY };
