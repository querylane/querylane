import type { useGetInstanceQuery } from "@/hooks/api/instance/detail";

type InstanceQueryData = ReturnType<typeof useGetInstanceQuery>["data"];

type InstanceRecord = NonNullable<NonNullable<InstanceQueryData>["instance"]>;

const DEFAULT_POSTGRES_PORT = 5432;

export type { InstanceRecord };

export { DEFAULT_POSTGRES_PORT };
