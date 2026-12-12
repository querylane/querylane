import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, test } from "@rstest/core";
import { handleLighthouseRequest } from "./lighthouse-mock-server";
import {
  loadLighthouseReports,
  summarizeLighthouseReports,
} from "./lighthouse-summary";

// Match the built-in Go SPA handler, not a Brotli-enabled reverse proxy.
test.each([
  { accept: "gzip, deflate, br", expected: "gzip" },
  { accept: "br, GZip; q=0.5", expected: "gzip" },
  { accept: "gzip;q=0", expected: null },
  { accept: "br, gzip ; Q = 0.00", expected: null },
  { accept: "br", expected: null },
  { accept: "identity", expected: null },
])("serves the SPA encoding for $accept", ({ accept, expected }) => {
  const dist = mkdtempSync(join(tmpdir(), "querylane-lighthouse-"));
  try {
    const source = "export const database = 'appdb';";
    writeFileSync(join(dist, "app.js"), source);
    const request = new Request("http://localhost/app.js");
    request.headers.set("Accept-Encoding", accept);
    expect(request.headers.get("Accept-Encoding")).toBe(accept);
    const response = handleLighthouseRequest(request, dist);
    expect(response.headers.get("Content-Encoding")).toBe(expected);
    const length =
      expected === "gzip"
        ? gzipSync(source).byteLength
        : Buffer.byteLength(source);
    expect(response.headers.get("Content-Length")).toBe(String(length));
  } finally {
    rmSync(dist, { recursive: true });
  }
});

test("reports only the latest complete Lighthouse run", () => {
  const dir = mkdtempSync(join(tmpdir(), "querylane-lighthouse-"));
  try {
    const audit = { numericValue: 0 };
    const perfect = { score: 1 };
    const current = {
      audits: {
        "cumulative-layout-shift": audit,
        "first-contentful-paint": { displayValue: "0.4 s", numericValue: 400 },
        interactive: audit,
        "largest-contentful-paint": audit,
        "speed-index": audit,
        "total-blocking-time": audit,
      },
      categories: {
        accessibility: perfect,
        "best-practices": perfect,
        performance: { score: 0.97 },
        seo: perfect,
      },
      fetchTime: "2026-07-16T12:00:00.000Z",
      requestedUrl: "http://localhost:4173/explorer",
    };
    const jsonPath = join(dir, "current.report.json");
    const manifest = join(dir, "manifest.json");
    writeFileSync(jsonPath, JSON.stringify(current));
    writeFileSync(join(dir, "old.report.json"), "not in the manifest");
    writeFileSync(manifest, JSON.stringify([{ jsonPath }]));

    const reports = loadLighthouseReports(dir);
    expect(reports).toEqual([current]);
    expect(summarizeLighthouseReports(reports)).toContain(
      "| http://localhost:4173/explorer | 97 | 100 | 100 | 100 | 0.4 s |"
    );

    for (const partial of [
      { ...current, audits: { ...current.audits, interactive: {} } },
      {
        ...current,
        categories: { ...current.categories, seo: { score: null } },
      },
    ]) {
      writeFileSync(jsonPath, JSON.stringify(partial));
      expect(() => loadLighthouseReports(dir)).toThrow();
    }
    writeFileSync(manifest, "[]");
    expect(() => loadLighthouseReports(dir)).toThrow();
  } finally {
    rmSync(dir, { recursive: true });
  }
});
