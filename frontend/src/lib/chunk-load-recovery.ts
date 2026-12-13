const TANSTACK_MODULE_NOT_FOUND_ERROR_PREFIXES = [
  "Failed to fetch dynamically imported module",
  "error loading dynamically imported module",
  "Importing a module script failed",
] as const;

const RSPACK_CHUNK_LOAD_ERROR_PATTERNS = [
  /loading (?:css )?chunk \S+ failed/iu,
];

const TANSTACK_ROUTER_RELOAD_KEY_PREFIX = "tanstack_router_reload:";

function readErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function isTanStackModuleNotFoundError(error: unknown) {
  const message = readErrorMessage(error);

  return TANSTACK_MODULE_NOT_FOUND_ERROR_PREFIXES.some((prefix) =>
    message.startsWith(prefix)
  );
}

function isRspackChunkLoadError(error: unknown) {
  const message = readErrorMessage(error);

  return RSPACK_CHUNK_LOAD_ERROR_PATTERNS.some((pattern) =>
    pattern.test(message)
  );
}

function isChunkLoadError(error: unknown) {
  return isTanStackModuleNotFoundError(error) || isRspackChunkLoadError(error);
}

function reloadKey(error: unknown) {
  return `${TANSTACK_ROUTER_RELOAD_KEY_PREFIX}${readErrorMessage(error)}`;
}

function canReloadChunk(error: unknown) {
  try {
    return globalThis.sessionStorage.getItem(reloadKey(error)) !== "1";
  } catch {
    return false;
  }
}

function reserveChunkLoadReloadAttempt(error: unknown) {
  if (!canReloadChunk(error)) {
    return false;
  }

  try {
    globalThis.sessionStorage.setItem(reloadKey(error), "1");

    return true;
  } catch {
    return false;
  }
}

function reloadPage() {
  globalThis.window.location.reload();
}

export {
  canReloadChunk,
  isChunkLoadError,
  reloadPage,
  reserveChunkLoadReloadAttempt,
};
