import type { GridEmptyMessage } from "@/components/data-grid/table-data-grid/result-data-grid-types";
import { formatCount } from "@/features/sql-workbench/display-format";
import { isNonEmptyString } from "@/lib/value-guards";

/**
 * Copy for a result grid that has columns but no rows. Nothing while rows may
 * still arrive.
 */
function gridEmptyState({
  rowCount,
  status,
}: {
  rowCount: number;
  status: "cancelled" | "error" | "idle" | "running" | "success";
}) {
  if (rowCount > 0 || status === "running") {
    return undefined;
  }

  if (status === "cancelled") {
    return {
      description: "The statement was cancelled before PostgreSQL sent a row.",
      title: "No rows received",
    } satisfies GridEmptyMessage | undefined;
  }

  return {
    description: "The statement ran and matched nothing.",
    title: "No rows returned",
  } satisfies GridEmptyMessage | undefined;
}

const SESSION_STATE_TAGS = new Set([
  "DEALLOCATE",
  "DEALLOCATE ALL",
  "DECLARE CURSOR",
  "DISCARD ALL",
  "DISCARD PLANS",
  "DISCARD SEQUENCES",
  "DISCARD TEMP",
  "LISTEN",
  "PREPARE",
  "RESET",
  "SET",
  "UNLISTEN",
]);

interface CommandOutcome {
  description: string;
  /** The PostgreSQL command tag, or null when the driver reported none. */
  tag: string | null;
  title: string;
}

/**
 * Describes a statement that completed without a result set: SET, DO, CALL,
 * CREATE TEMP TABLE, and in a future write mode INSERT/UPDATE/DELETE.
 */
function describeCommandOutcome({
  commandTag,
  rowsAffected,
}: {
  commandTag: string | undefined;
  rowsAffected: number | undefined;
}) {
  const tag =
    isNonEmptyString(commandTag) && commandTag.length > 0 ? commandTag : null;

  const affected = rowsAffected ?? 0;

  if (isNonEmptyString(tag) && SESSION_STATE_TAGS.has(tag)) {
    return {
      description:
        "This only changed session state, and it does not carry over: every statement runs in its own read-only transaction. Schema-qualify names (schema.table) instead of setting search_path.",
      tag,
      title: tag,
    } satisfies CommandOutcome;
  }

  if (affected > 0) {
    return {
      description: `${formatCount(affected)} ${affected === 1 ? "row" : "rows"} affected. PostgreSQL returned no result set.`,
      tag,
      title: tag ?? "Statement completed",
    } satisfies CommandOutcome;
  }

  return {
    description: "PostgreSQL ran the statement and returned no result set.",
    tag,
    title: tag ?? "Statement completed",
  } satisfies CommandOutcome;
}

export type { CommandOutcome };

export { describeCommandOutcome, gridEmptyState };
