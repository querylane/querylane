import { en } from "zod/locales";
import { z } from "zod/mini";
import { isNonEmptyString } from "@/lib/value-guards";
import type { TableFilterState } from "./filter-state";
import { MAX_FILTER_RULES } from "./filter-state";
import { DEFAULT_FILTER_LOGIC, FILTER_LOGICS } from "./logic";
import { FILTER_OPERATORS } from "./operators";

z.config(en());

type TableFilterSearchParseResult =
  | { error: null; ok: true; state: TableFilterState }
  | { error: string; ok: false; state: TableFilterState };

const TABLE_FILTER_SEARCH_PARSE_ERROR_MESSAGE =
  "Filter URL is malformed. Clear the filter and try again.";

const compactRuleSearchSchema = z.object({
  c: z.string().check(z.minLength(1)),
  i: z.string().check(z.minLength(1)),
  l: z.optional(z.enum(FILTER_LOGICS)),
  n: z.optional(z.boolean()),
  o: z.enum(FILTER_OPERATORS),
  v: z._default(z.string(), ""),
  v2: z.optional(z.string()),
});

const tableFilterSearchSchema = z.object({
  l: z._default(z.enum(FILTER_LOGICS), DEFAULT_FILTER_LOGIC),
  r: z._default(z.array(compactRuleSearchSchema), []),
});

const emptyFilterState = () =>
  ({ logic: DEFAULT_FILTER_LOGIC, rules: [] }) satisfies TableFilterState;

const parseTableFilterSearchResult = (value: string | undefined) => {
  if (!isNonEmptyString(value)) {
    return {
      error: null,
      ok: true,
      state: emptyFilterState(),
    } satisfies TableFilterSearchParseResult;
  }

  try {
    const parsed = tableFilterSearchSchema.safeParse(JSON.parse(value));

    if (!parsed.success) {
      return {
        error: TABLE_FILTER_SEARCH_PARSE_ERROR_MESSAGE,
        ok: false,
        state: emptyFilterState(),
      } satisfies TableFilterSearchParseResult;
    }

    return {
      error: null,
      ok: true,
      state: {
        logic: parsed.data.l,
        rules: parsed.data.r.slice(0, MAX_FILTER_RULES).map((rule) => ({
          column: rule.c,
          id: rule.i,
          ...(rule.l === undefined ? {} : { logic: rule.l }),
          ...(rule.n === undefined ? {} : { negated: rule.n }),
          operator: rule.o,
          value: rule.v,
          value2: rule.v2,
        })),
      },
    } satisfies TableFilterSearchParseResult;
  } catch {
    return {
      error: TABLE_FILTER_SEARCH_PARSE_ERROR_MESSAGE,
      ok: false,
      state: emptyFilterState(),
    } satisfies TableFilterSearchParseResult;
  }
};

const parseTableFilterSearch = (value: string | undefined) =>
  parseTableFilterSearchResult(value).state;

const serializeTableFilterSearch = (state: Readonly<TableFilterState>) =>
  state.rules.length === 0 && state.logic === DEFAULT_FILTER_LOGIC
    ? undefined
    : JSON.stringify({
        l: state.logic,
        r: state.rules.slice(0, MAX_FILTER_RULES).map((rule) => ({
          c: rule.column,
          i: rule.id,
          ...(rule.logic === undefined ? {} : { l: rule.logic }),
          ...(rule.negated === true ? { n: true } : {}),
          o: rule.operator,
          v: rule.value,
          ...(rule.value2 === undefined ? {} : { v2: rule.value2 }),
        })),
      });

export type { TableFilterSearchParseResult };

export {
  parseTableFilterSearch,
  parseTableFilterSearchResult,
  serializeTableFilterSearch,
};
