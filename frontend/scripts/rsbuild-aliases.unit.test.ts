import { describe, expect, test } from "@rstest/core";
import { resolveRenderer } from "../rsbuild.aliases";

describe("resolveRenderer", () => {
  test("keeps React native by default and when profiling", () => {
    const mode = resolveRenderer({});
    expect(mode.renderer).toBe("react");
    expect(mode.aliases).toEqual({});
    expect(resolveRenderer({ QUERYLANE_RENDERER: "" })).toEqual(mode);
    expect(resolveRenderer({ QUERYLANE_REACT_PROFILE: "1" })).toEqual(mode);
  });

  test("uses exact Redact aliases and a separate build cache", () => {
    const native = resolveRenderer({ QUERYLANE_RENDERER: "react" });
    const redact = resolveRenderer({ QUERYLANE_RENDERER: "redact" });
    expect(redact.renderer).toBe("redact");
    expect(redact.aliases).toHaveProperty("react$", "@tanstack/redact");
    expect(redact.aliases).toHaveProperty(
      "react-dom/client$",
      "@tanstack/redact/dom-client"
    );
    expect(redact.aliases).not.toHaveProperty("react");
    expect(redact.buildCacheKey).not.toBe(native.buildCacheKey);
  });

  test("rejects native React profiling under Redact", () => {
    expect(() =>
      resolveRenderer({
        QUERYLANE_RENDERER: "redact",
        QUERYLANE_REACT_PROFILE: "1",
      })
    ).toThrow("React profiling requires the native React renderer");
  });

  test("rejects unsupported renderers rather than silently building React", () => {
    expect(() => resolveRenderer({ QUERYLANE_RENDERER: "typo" })).toThrow(
      'QUERYLANE_RENDERER must be "react" or "redact"'
    );
  });
});
