const SSL_MODE_OPTIONS = [
  {
    description: "Never use TLS. Connect only over an unencrypted session.",
    value: "disable",
  },
  {
    description: "Try an unencrypted connection first, then fall back to TLS.",
    value: "allow",
  },
  {
    description: "Try TLS first, then fall back to an unencrypted connection.",
    value: "prefer",
  },
  {
    description:
      "Require TLS encryption without verifying the server CA or hostname.",
    value: "require",
  },
  {
    description:
      "Require TLS and verify the server certificate against a trusted CA.",
    value: "verify-ca",
  },
  {
    description:
      "Require TLS and verify both the trusted CA and the server hostname.",
    value: "verify-full",
  },
] as const;

type SslModeOption = (typeof SSL_MODE_OPTIONS)[number];

type SslModeOptionValue = SslModeOption["value"];

function getSslModeOption(value: string | undefined) {
  return SSL_MODE_OPTIONS.find((option) => option.value === value);
}

export type { SslModeOptionValue };

export { getSslModeOption, SSL_MODE_OPTIONS };
