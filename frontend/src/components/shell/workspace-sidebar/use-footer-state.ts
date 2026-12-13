"use client";

import {
  CONSOLE_CONFIG_STATIC_QUERY_OPTIONS,
  useGetConsoleConfigQuery,
} from "@/hooks/api/console";
import { resolveQuerylaneAboutMetadata } from "@/lib/app-metadata";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import packageJson from "../../../../package.json" with { type: "json" };

const FRONTEND_PACKAGE_VERSION = packageJson.version;

export function useSidebarFooterState() {
  const {
    data: consoleConfig,
    error: consoleConfigError,
    refetch: refetchConsoleConfig,
  } = useGetConsoleConfigQuery(undefined, {
    ...CONSOLE_CONFIG_STATIC_QUERY_OPTIONS,
    meta: {
      appErrorSurface: "inline",
    },
  });

  const aboutMetadata = resolveQuerylaneAboutMetadata(
    consoleConfig?.buildInfo,
    FRONTEND_PACKAGE_VERSION
  );

  const footerError = consoleConfigError
    ? normalizeAppUiError(consoleConfigError, {
        area: "sidebar-footer",
        source: "query",
      })
    : null;

  return {
    aboutMetadata,
    footerError,
    retryFooter: () => refetchConsoleConfig(),
  };
}
