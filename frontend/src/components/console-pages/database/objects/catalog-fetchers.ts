import type {
  OtherDatabaseObject,
  OtherObjectCategory,
} from "@/components/console-pages/database/objects/database-object-categories";
import type { OtherObjectsRowExecutor } from "@/components/console-pages/database/objects/execute-catalog-query";
import type { QueryRow } from "@/components/console-pages/database/objects/object-projections";
import { queryRowToObject } from "@/components/console-pages/database/objects/object-projections";
import {
  BROWSE_PAGE_SIZE,
  buildCronJobsSummaryStatement,
  buildOtherObjectsBrowseStatement,
  buildOtherObjectsSummaryStatement,
  HAS_CRON_JOBS_SQL,
} from "@/components/console-pages/database/objects/other-database-objects-sql";

const SUMMARY_ROW_LIMIT = 100;

const EXECUTE_BATCH_SIZE = 100;

interface OtherObjectsCategorySummary {
  objects: OtherDatabaseObject[];
  total: number;
}

type OtherObjectsSummary = Partial<
  Record<OtherObjectCategory, OtherObjectsCategorySummary>
>;

interface OtherObjectsBrowsePage {
  hasMore: boolean;
  objects: OtherDatabaseObject[];
}

const mergeSummaryRows = (summary: OtherObjectsSummary, rows: QueryRow[]) => {
  for (const row of rows) {
    const object = queryRowToObject(row);

    if (!object) {
      continue;
    }

    const { category_total: categoryTotal = "0" } = row;
    const total = Number(categoryTotal);
    const entry = summary[object.category] ?? { objects: [], total };

    entry.objects.push(object);

    entry.total = Number.isFinite(total) ? total : entry.objects.length;

    summary[object.category] = entry;
  }
};

const hasCronJobsTable = async ({
  execute,
  parent,
}: {
  execute: OtherObjectsRowExecutor;
  parent: string;
}) => {
  const rows = await execute({
    parent,
    rowLimit: 1,
    statement: HAS_CRON_JOBS_SQL,
  });

  const { has_cron_job_table: hasCronTable } = rows[0] ?? {};

  return hasCronTable === "true";
};

const fetchOtherDatabaseObjectsSummary = async ({
  execute,
  parent,
}: {
  execute: OtherObjectsRowExecutor;
  parent: string;
}) => {
  const [summaryRows, cronRows] = await Promise.all([
    execute({
      parent,
      rowLimit: SUMMARY_ROW_LIMIT,
      statement: buildOtherObjectsSummaryStatement(),
    }),
    fetchCronJobsSummaryRows({ execute, parent }),
  ]);

  const summary: OtherObjectsSummary = {};

  mergeSummaryRows(summary, summaryRows);

  mergeSummaryRows(summary, cronRows);

  return summary;
};

const fetchCronJobsSummaryRows = async ({
  execute,
  parent,
}: {
  execute: OtherObjectsRowExecutor;
  parent: string;
}) => {
  if (!(await hasCronJobsTable({ execute, parent }))) {
    return [] satisfies QueryRow[];
  }

  return await execute({
    parent,
    rowLimit: SUMMARY_ROW_LIMIT,
    statement: buildCronJobsSummaryStatement(),
  });
};

const fetchOtherObjectsBrowsePage = async ({
  afterSortKey,
  category,
  cronJobsAvailable,
  execute,
  parent,
  search,
}: {
  afterSortKey?: string | undefined;
  category: OtherObjectCategory;
  cronJobsAvailable?: boolean | undefined;
  execute: OtherObjectsRowExecutor;
  parent: string;
  search?: string | undefined;
}) => {
  if (
    category === "cronJobs" &&
    !(cronJobsAvailable ?? (await hasCronJobsTable({ execute, parent })))
  ) {
    return { hasMore: false, objects: [] } satisfies OtherObjectsBrowsePage;
  }

  const rows = await execute({
    parent,
    rowLimit: BROWSE_PAGE_SIZE + 1,
    statement: buildOtherObjectsBrowseStatement({
      afterSortKey,
      category,
      search,
    }),
  });

  return {
    hasMore: rows.length > BROWSE_PAGE_SIZE,
    objects: rows
      .slice(0, BROWSE_PAGE_SIZE)
      .map((value) => queryRowToObject(value))
      .filter((object) => object !== null),
  } satisfies OtherObjectsBrowsePage;
};

export type { OtherObjectsBrowsePage, OtherObjectsSummary };

export {
  EXECUTE_BATCH_SIZE,
  fetchOtherDatabaseObjectsSummary,
  fetchOtherObjectsBrowsePage,
  hasCronJobsTable,
};
