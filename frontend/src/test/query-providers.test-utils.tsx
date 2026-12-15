import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { transport } from "@/lib/rpc/transport";

const createQueryWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { gcTime: Number.POSITIVE_INFINITY, retry: false },
      queries: { gcTime: Number.POSITIVE_INFINITY, retry: false },
    },
  });

  return { queryClient, wrapper: QueryProviders.bind(null, queryClient) };
};

const QueryProviders = (
  queryClient: QueryClient,
  { children }: { children: ReactNode }
) => (
  <TransportProvider transport={transport}>
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  </TransportProvider>
);

export { createQueryWrapper };
