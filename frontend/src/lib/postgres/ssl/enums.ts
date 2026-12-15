import {
  PostgresConfig_SslMode,
  PostgresConfig_SslNegotiation,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

import type { SslModeOptionValue } from "./modes";

const modeNames: Readonly<Record<number, SslModeOptionValue>> = {
  [PostgresConfig_SslMode.UNSPECIFIED]: "prefer",
  [PostgresConfig_SslMode.PREFER]: "prefer",
  [PostgresConfig_SslMode.ALLOW]: "allow",
  [PostgresConfig_SslMode.DISABLED]: "disable",
  [PostgresConfig_SslMode.REQUIRE]: "require",
  [PostgresConfig_SslMode.VERIFY_CA]: "verify-ca",
  [PostgresConfig_SslMode.VERIFY_FULL]: "verify-full",
} satisfies Record<PostgresConfig_SslMode, SslModeOptionValue>;

export const formatSslMode = (mode: PostgresConfig_SslMode) =>
  modeNames[mode] ?? "prefer";

export const toSslMode = (value: string) => {
  switch (value) {
    case "disable": {
      return PostgresConfig_SslMode.DISABLED;
    }
    case "allow": {
      return PostgresConfig_SslMode.ALLOW;
    }
    case "require": {
      return PostgresConfig_SslMode.REQUIRE;
    }
    case "verify-ca": {
      return PostgresConfig_SslMode.VERIFY_CA;
    }
    case "verify-full": {
      return PostgresConfig_SslMode.VERIFY_FULL;
    }
    default: {
      return PostgresConfig_SslMode.PREFER;
    }
  }
};

export const formatSslNegotiation = (
  negotiation: PostgresConfig_SslNegotiation
) => {
  if (
    normalizeSslNegotiation(negotiation) ===
    PostgresConfig_SslNegotiation.DIRECT
  ) {
    return "direct";
  }

  return "postgres";
};

export const toSslNegotiation = (value: string) => {
  switch (value) {
    case "direct": {
      return PostgresConfig_SslNegotiation.DIRECT;
    }
    case "postgres": {
      return PostgresConfig_SslNegotiation.POSTGRES;
    }
    default: {
      return PostgresConfig_SslNegotiation.POSTGRES;
    }
  }
};

export const normalizeSslNegotiation = (
  negotiation: PostgresConfig_SslNegotiation | undefined
) => {
  if (negotiation === PostgresConfig_SslNegotiation.DIRECT) {
    return PostgresConfig_SslNegotiation.DIRECT;
  }

  return PostgresConfig_SslNegotiation.POSTGRES;
};
