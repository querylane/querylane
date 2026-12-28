import { en } from "zod/locales";
import { catch as catchSchema, z } from "zod/mini";

z.config(en());

const MAX_COLUMN_ID_LENGTH = 100;

const MAX_LIST_KEY_LENGTH = 512;

const MAX_SELECTED_COLUMNS = 2000;

const MAX_SORT_COLUMNS = 8;

const listKey = z
  .string()
  .check(z.minLength(1), z.maxLength(MAX_LIST_KEY_LENGTH));

const columnId = z
  .string()
  .check(z.minLength(1), z.maxLength(MAX_COLUMN_ID_LENGTH));

const selectedColumns = z
  .array(columnId)
  .check(z.maxLength(MAX_SELECTED_COLUMNS));

const sortColumns = z
  .array(z.object({ id: columnId, desc: z.boolean() }))
  .check(z.maxLength(MAX_SORT_COLUMNS));

const columnSelections = catchSchema(
  z.optional(z.record(listKey, selectedColumns)),
  undefined
);

const listColumnsSearchSchema = z.object({
  columnOrder: columnSelections,
  listSort: catchSchema(z.optional(z.record(listKey, sortColumns)), undefined),
  columns: columnSelections,
});

type ListColumnsSearch = z.infer<typeof listColumnsSearchSchema>;

export type { ListColumnsSearch };

export { listColumnsSearchSchema, MAX_SORT_COLUMNS };
