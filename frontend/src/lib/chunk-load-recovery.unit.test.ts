import { afterEach, describe, expect, test } from "@rstest/core";

import {
  isChunkLoadError,
  reserveChunkLoadReloadAttempt,
} from "@/lib/chunk-load-recovery";

const RSPACK_CHUNK_ERROR = new Error(
  "Loading chunk 9818 failed.\n(missing: https://demo.querylane.net/static/js/async/9818.55e76f5dd2.js)"
);

const NATIVE_DYNAMIC_IMPORT_ERROR = new Error(
  "Failed to fetch dynamically imported module: https://demo.querylane.net/static/js/async/9818.55e76f5dd2.js"
);

describe("chunk load recovery", () => {
  afterEach(() => {
    globalThis.window.sessionStorage.clear();
  });

  test("recognizes TanStack native dynamic import failures and Rspack chunk failures", () => {
    expect(isChunkLoadError(NATIVE_DYNAMIC_IMPORT_ERROR)).toBe(true);
    expect(isChunkLoadError(RSPACK_CHUNK_ERROR)).toBe(true);

    expect(isChunkLoadError(new Error("database connection failed"))).toBe(
      false
    );
  });

  test("reserves one reload per missing file in this tab", () => {
    expect(reserveChunkLoadReloadAttempt(RSPACK_CHUNK_ERROR)).toBe(true);

    expect(
      reserveChunkLoadReloadAttempt(new Error(RSPACK_CHUNK_ERROR.message))
    ).toBe(false);

    expect(reserveChunkLoadReloadAttempt(NATIVE_DYNAMIC_IMPORT_ERROR)).toBe(
      true
    );
  });
});
