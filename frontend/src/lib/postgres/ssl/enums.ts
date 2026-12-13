import {
  PostgresConfig_SslMode,
  PostgresConfig_SslNegotiation,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

export function formatSslMode(mode: PostgresConfig_SslMode) {
  switch (mode) {
    case PostgresConfig_SslMode.ALLOW:
      return "allow";
    case PostgresConfig_SslMode.DISABLED:
      return "disable";
    case PostgresConfig_SslMode.REQUIRE:
      return "require";
    case PostgresConfig_SslMode.VERIFY_CA:
      return "verify-ca";
    case PostgresConfig_SslMode.VERIFY_FULL:
      return "verify-full";
    case PostgresConfig_SslMode.UNSPECIFIED:
    case PostgresConfig_SslMode.PREFER:
    default:
      return "prefer";
  }
}

export function toSslMode(value: string) {
  switch (value) {
    case "disable":
      return PostgresConfig_SslMode.DISABLED;
    case "allow":
      return PostgresConfig_SslMode.ALLOW;
    case "require":
      return PostgresConfig_SslMode.REQUIRE;
    case "verify-ca":
      return PostgresConfig_SslMode.VERIFY_CA;
    case "verify-full":
      return PostgresConfig_SslMode.VERIFY_FULL;
    default:
      return PostgresConfig_SslMode.PREFER;
  }
}

export function formatSslNegotiation(
  negotiation: PostgresConfig_SslNegotiation
) {
  if (
    normalizeSslNegotiation(negotiation) ===
    PostgresConfig_SslNegotiation.DIRECT
  ) {
    return "direct";
  }

  return "postgres";
}

export function toSslNegotiation(value: string) {
  switch (value) {
    case "direct":
      return PostgresConfig_SslNegotiation.DIRECT;
    case "postgres":
      return PostgresConfig_SslNegotiation.POSTGRES;
    default:
      return PostgresConfig_SslNegotiation.POSTGRES;
  }
}

export function normalizeSslNegotiation(
  negotiation: PostgresConfig_SslNegotiation | undefined
) {
  if (negotiation === PostgresConfig_SslNegotiation.DIRECT) {
    return PostgresConfig_SslNegotiation.DIRECT;
  }

  return PostgresConfig_SslNegotiation.POSTGRES;
}
