import { en } from "zod/locales";
import { catch as catchSchema, z } from "zod/mini";

z.config(en());

const MAX_COLUMN_ID_LENGTH = 100;

const MAX_LIST_KEY_LENGTH = 512;

const MAX_SELECTED_COLUMNS = 2000;

const MAX_SORT_COLUMNS = 8;

const listColumnsSearchSchema = z.object({
  columnOrder: catchSchema(
    z.optional(
      z.record(
        z.string().check(z.minLength(1), z.maxLength(MAX_LIST_KEY_LENGTH)),
        z
          .array(
            z.string().check(z.minLength(1), z.maxLength(MAX_COLUMN_ID_LENGTH))
          )
          .check(z.maxLength(MAX_SELECTED_COLUMNS))
      )
    ),
    undefined
  ),
  listSort: catchSchema(
    z.optional(
      z.record(
        z.string().check(z.minLength(1), z.maxLength(MAX_LIST_KEY_LENGTH)),
        z
          .array(
            z.object({
              id: z
                .string()
                .check(z.minLength(1), z.maxLength(MAX_COLUMN_ID_LENGTH)),
              desc: z.boolean(),
            })
          )
          .check(z.maxLength(MAX_SORT_COLUMNS))
      )
    ),
    undefined
  ),
  columns: catchSchema(
    z.optional(
      z.record(
        z.string().check(z.minLength(1), z.maxLength(MAX_LIST_KEY_LENGTH)),
        z
          .array(
            z.string().check(z.minLength(1), z.maxLength(MAX_COLUMN_ID_LENGTH))
          )
          .check(z.maxLength(MAX_SELECTED_COLUMNS))
      )
    ),
    undefined
  ),
});

type ListColumnsSearch = z.infer<typeof listColumnsSearchSchema>;

export type { ListColumnsSearch };

export { listColumnsSearchSchema, MAX_SORT_COLUMNS };
