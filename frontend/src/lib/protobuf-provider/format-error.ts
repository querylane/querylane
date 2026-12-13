import { Code, ConnectError } from "@connectrpc/connect";
import { BadRequestSchema } from "@/protogen/google/rpc/error_details_pb";

const CODE_LABELS: Record<number, string> = {
  [Code.Canceled]: "canceled",
  [Code.Unknown]: "unknown",
  [Code.InvalidArgument]: "invalid_argument",
  [Code.DeadlineExceeded]: "deadline_exceeded",
  [Code.NotFound]: "not_found",
  [Code.AlreadyExists]: "already_exists",
  [Code.PermissionDenied]: "permission_denied",
  [Code.ResourceExhausted]: "resource_exhausted",
  [Code.FailedPrecondition]: "failed_precondition",
  [Code.Aborted]: "aborted",
  [Code.OutOfRange]: "out_of_range",
  [Code.Unimplemented]: "unimplemented",
  [Code.Internal]: "internal",
  [Code.Unavailable]: "unavailable",
  [Code.DataLoss]: "data_loss",
  [Code.Unauthenticated]: "unauthenticated",
};

function grpcCodeLabel(code: number) {
  return CODE_LABELS[code] ?? `code_${code}`;
}

function formatConnectError(error: unknown) {
  if (error instanceof ConnectError) {
    const violations = extractFieldViolations(error);
    const { code, rawMessage } = error;
    const codeLabel = grpcCodeLabel(code);

    const parts: string[] = [];

    if (rawMessage) {
      parts.push(rawMessage);
    }

    if (violations.length > 0) {
      parts.push(
        violations.map((v) => `${v.field}: ${v.description}`).join("; ")
      );
    }

    if (parts.length === 0) {
      return codeLabel;
    }

    return `${parts.join(" — ")} (code: ${codeLabel})`;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

interface FieldViolation {
  description: string;
  field: string;
}

function extractFieldViolations(error: ConnectError) {
  const violations: FieldViolation[] = [];

  try {
    for (const badRequest of error.findDetails(BadRequestSchema)) {
      for (const v of badRequest.fieldViolations) {
        violations.push({ description: v.description, field: v.field });
      }
    }
  } catch {
    return violations;
  }

  return violations;
}

function formatToastErrorMessage({
  action,
  entity,
  error,
}: {
  action: string;
  entity: string;
  error: unknown;
}) {
  return `Failed to ${action} ${entity}: ${formatConnectError(error)}`;
}

export {
  extractFieldViolations,
  type FieldViolation,
  formatConnectError,
  formatToastErrorMessage,
  grpcCodeLabel,
};
