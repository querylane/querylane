const TANSTACK_MODULE_NOT_FOUND_ERROR_PREFIXES = [
  "Failed to fetch dynamically imported module",
  "error loading dynamically imported module",
  "Importing a module script failed",
] as const;

const RSPACK_CHUNK_LOAD_ERROR_PATTERNS = [
  /loading (?:css )?chunk \S+ failed/iu,
];

const TANSTACK_ROUTER_RELOAD_KEY_PREFIX = "tanstack_router_reload:";

const readErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const isTanStackModuleNotFoundError = (error: unknown) => {
  const message = readErrorMessage(error);

  return TANSTACK_MODULE_NOT_FOUND_ERROR_PREFIXES.some((prefix) =>
    message.startsWith(prefix)
  );
};

const isRspackChunkLoadError = (error: unknown) => {
  const message = readErrorMessage(error);

  return RSPACK_CHUNK_LOAD_ERROR_PATTERNS.some((pattern) =>
    pattern.test(message)
  );
};

const isChunkLoadError = (error: unknown) =>
  isTanStackModuleNotFoundError(error) || isRspackChunkLoadError(error);

const reloadKey = (error: unknown) =>
  `${TANSTACK_ROUTER_RELOAD_KEY_PREFIX}${readErrorMessage(error)}`;

const canReloadChunk = (error: unknown) => {
  try {
    return globalThis.sessionStorage.getItem(reloadKey(error)) !== "1";
  } catch {
    return false;
  }
};

const reserveChunkLoadReloadAttempt = (error: unknown) => {
  if (!canReloadChunk(error)) {
    return false;
  }

  try {
    globalThis.sessionStorage.setItem(reloadKey(error), "1");

    return true;
  } catch {
    return false;
  }
};

const reloadPage = () => {
  globalThis.window.location.reload();
};

export {
  canReloadChunk,
  isChunkLoadError,
  reloadPage,
  reserveChunkLoadReloadAttempt,
};
