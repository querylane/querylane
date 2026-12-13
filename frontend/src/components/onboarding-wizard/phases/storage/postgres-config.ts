import { create as createProto } from "@bufbuild/protobuf";
import {
  PostgresConfig_SslMode,
  PostgresConfig_SslNegotiation,
  PostgresConfigSchema,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

export function toPostgresConfig(values: {
  database?: string | undefined;
  host?: string | undefined;
  password?: string | undefined;
  port?: number | undefined;
  sslMode?: PostgresConfig_SslMode | undefined;
  sslNegotiation?: PostgresConfig_SslNegotiation | undefined;
  username?: string | undefined;
}) {
  return createProto(PostgresConfigSchema, {
    database: values.database ?? "",
    host: values.host ?? "",
    password: values.password ?? "",
    port: values.port ?? 0,
    sslMode: values.sslMode ?? PostgresConfig_SslMode.UNSPECIFIED,
    sslNegotiation:
      values.sslNegotiation ?? PostgresConfig_SslNegotiation.POSTGRES,
    username: values.username ?? "",
  });
}
