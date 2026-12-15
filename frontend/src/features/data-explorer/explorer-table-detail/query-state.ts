interface QueryErrorLike {
  error: unknown;
}

interface QueryErrorDescriptor {
  endpoint?: string | undefined;
  label: string;
  query: QueryErrorLike;
}

interface QueryErrorResult {
  endpoint?: string | undefined;
  error: unknown;
  label: string;
}

export const collectQueryErrors = (...queries: QueryErrorDescriptor[]) =>
  queries.flatMap(({ endpoint, label, query }) => {
    const failed = Boolean(query.error);

    return failed ? [{ endpoint, error: query.error, label }] : [];
  });

export type { QueryErrorResult };
