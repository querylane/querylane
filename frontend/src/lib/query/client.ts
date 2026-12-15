import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import type { AppErrorSurface } from "@/lib/errors/context";

import { normalizeAppUiError } from "@/lib/errors/normalize";
import { reportAppUiError } from "@/lib/errors/reporting";
import { MUTATION_DEFAULTS, QUERY_DEFAULTS } from "@/lib/query/defaults";

const getErrorSurface = (meta: unknown) => {
  if (typeof meta !== "object" || meta === null) {
    return null;
  }

  const surface = (meta as { appErrorSurface?: AppErrorSurface })
    .appErrorSurface;

  return surface ?? null;
};

export const queryClient = new QueryClient({
  defaultOptions: {
    mutations: MUTATION_DEFAULTS,
    queries: {
      ...QUERY_DEFAULTS,
      throwOnError: (_, query) => getErrorSurface(query.meta) === "route",
    },
  },
  mutationCache: new MutationCache({
    onError: (error, ...context) => {
      const { 2: mutation } = context;
      const surface = getErrorSurface(mutation.meta);

      if (surface === "silent") {
        return;
      }

      reportAppUiError(
        normalizeAppUiError(error, {
          area: "mutation",
          source: "mutation",
          surface: surface ?? "toast",
        })
      );
    },
  }),
  queryCache: new QueryCache({
    onError: (error, query) => {
      const surface = getErrorSurface(query.meta);

      if (surface === "route" || surface === "silent") {
        return;
      }

      reportAppUiError(
        normalizeAppUiError(error, {
          area: "query",
          source: "query",
          surface: surface ?? "inline",
        })
      );
    },
  }),
});
