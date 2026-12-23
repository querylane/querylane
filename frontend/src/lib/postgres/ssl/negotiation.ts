import { isOneOf } from "@/lib/value-guards";

const DIRECT_SSL_NEGOTIATION_SSL_MODES = [
  "require",
  "verify-ca",
  "verify-full",
] as const;

const SSL_NEGOTIATION_OPTIONS = [
  {
    description:
      "Ask PostgreSQL whether SSL is supported before starting TLS. This is the most compatible option.",
    value: "postgres",
  },
  {
    description:
      "Start TLS immediately with libpq sslnegotiation=direct. Requires SSL mode require or stronger.",
    value: "direct",
  },
] as const;

type SslNegotiationOption = (typeof SSL_NEGOTIATION_OPTIONS)[number];

type SslNegotiationOptionValue = SslNegotiationOption["value"];

const getSslNegotiationOption = (value: string | undefined) =>
  SSL_NEGOTIATION_OPTIONS.find((option) => option.value === value);

const isDirectSslNegotiationMode = (sslMode: string) =>
  isOneOf(DIRECT_SSL_NEGOTIATION_SSL_MODES, sslMode);

export type { SslNegotiationOptionValue };

export {
  getSslNegotiationOption,
  isDirectSslNegotiationMode,
  SSL_NEGOTIATION_OPTIONS,
};
