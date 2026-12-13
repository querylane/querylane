import { create, toBinary } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import { expect, test } from "@rstest/core";
import { act, render, screen } from "@testing-library/react";
import { toast } from "@ui-sdk/react/toast";
import { Toaster } from "@/components/ui/feedback/toast";
import {
  PostgreSqlErrorDetailSchema,
  PostgreSqlErrorKind,
  PostgreSqlErrorRetryGuidance,
} from "@/protogen/querylane/console/v1alpha1/errors_pb";
import { consumeObservedConsoleError } from "../../../test.console-guard";
import { normalizeAppUiError } from "./normalize";
import { reportAppUiError } from "./reporting";

const postgresDetail = "querylane.console.v1alpha1.PostgreSqlErrorDetail";
const credential = "password=top-secret private.example.test";

test.each([
  {
    kind: "structured",
    code: Code.PermissionDenied,
    value: toBinary(
      PostgreSqlErrorDetailSchema,
      create(PostgreSqlErrorDetailSchema, {
        conditionName: "insufficient_privilege",
        kind: PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_PERMISSION_DENIED,
        operation: "execute_query",
        retryGuidance:
          PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_AFTER_CORRECTION,
        serverFields: { detail: credential, message: credential },
        sqlstate: "42501",
      })
    ),

    title: "PostgreSQL permission denied",
    summary: "PostgreSQL insufficient_privilege during execute_query",
    retryGuidance: "Correct the issue before retrying.",
  },
  {
    kind: "malformed",
    code: Code.Unknown,
    value: new Uint8Array([0xff]),
    title: "PostgreSQL error",
    summary: "PostgreSQL error",
    retryGuidance: null,
  },
])(
  "reports $kind PostgreSQL diagnostics once without exposing credentials",
  ({ code, value, title, summary, retryGuidance }) => {
    const error = new ConnectError(`PostgreSQL: ${credential}`, code);

    error.details = [{ type: postgresDetail, value }];

    const view = render(<Toaster />);

    try {
      const normalized = normalizeAppUiError(error, {
        source: "mutation",
        surface: "toast",
      });

      expect(normalized).toMatchObject({
        blockingReason: null,
        retryGuidance,
        summary,
        title,
      });

      expect(normalized.technicalDetails).toContain(credential);

      act(() => {
        reportAppUiError(normalized);

        reportAppUiError(normalized);
      });

      const notification = screen.getByRole("region", {
        name: "Notifications",
      });

      expect(notification.textContent).toContain(title);
      expect(notification.textContent).toContain(summary);
      expect(notification.textContent).not.toContain(credential);
      expect(toast.toasts()).toMatchObject([{ type: "error" }]);
      expect(JSON.stringify(toast.toasts())).not.toContain(credential);

      expect(
        consumeObservedConsoleError(
          (reported) =>
            reported instanceof Error &&
            reported.message === title &&
            reported.stack?.includes(credential) !== true
        )
      ).toBe(true);
    } finally {
      view.unmount();

      toast.dismiss();
    }
  }
);
