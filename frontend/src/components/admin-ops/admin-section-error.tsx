import { AppInlineError } from "@/components/shell/errors/error-view";
import { normalizeAppUiError } from "@/lib/errors/normalize";

/**
 * Inline error banner for one admin-ops section. Sections keep polling
 * independently, so an error in one (e.g. storage stats) must not blank the
 * others.
 */
export const AdminSectionError = ({
  area,
  error,
  onRetry,
}: {
  area: string;
  error: unknown;
  onRetry: () => Promise<unknown>;
}) => (
  <AppInlineError
    error={normalizeAppUiError(error, { area, source: "query" })}
    onRetry={onRetry}
  />
);
