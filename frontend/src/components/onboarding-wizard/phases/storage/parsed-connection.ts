import type { UseProtoFormReturn } from "@/hooks/use-proto-form/use-proto-form";
import type { parsePostgresConnectionString } from "@/lib/postgres/connection-string";
import { toSslMode, toSslNegotiation } from "@/lib/postgres/ssl/enums";
import type { PostgresConfigSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";

type ParsedStringField = "database" | "host" | "password" | "username";

type ParsedConnection = NonNullable<
  ReturnType<typeof parsePostgresConnectionString>
>;

const APPLIED_CONNECTION_FIELD_OPTIONS = {
  shouldDirty: true,
  shouldValidate: true,
} as const;

const applyParsedConnectionFields = (
  parsed: ParsedConnection,
  setValue: UseProtoFormReturn<typeof PostgresConfigSchema>["setValue"]
) => {
  const parsedStringFields: [ParsedStringField, string | undefined][] = [
    ["host", parsed.host],
    ["database", parsed.database],
    ["username", parsed.username],
    ["password", parsed.password],
  ];

  for (const [fieldName, fieldValue] of parsedStringFields) {
    if (fieldValue !== undefined) {
      setValue(fieldName, fieldValue, APPLIED_CONNECTION_FIELD_OPTIONS);
    }
  }

  if (parsed.port !== undefined) {
    setValue("port", parsed.port, APPLIED_CONNECTION_FIELD_OPTIONS);
  }

  if (parsed.sslMode !== undefined) {
    setValue(
      "sslMode",
      toSslMode(parsed.sslMode),
      APPLIED_CONNECTION_FIELD_OPTIONS
    );
  }

  setValue(
    "sslNegotiation",
    toSslNegotiation(parsed.sslNegotiation),
    APPLIED_CONNECTION_FIELD_OPTIONS
  );
};

export { applyParsedConnectionFields };
