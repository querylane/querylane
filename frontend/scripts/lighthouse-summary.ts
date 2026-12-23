#!/usr/bin/env bun

import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import process from "node:process";
import { z } from "zod";

const DEFAULT_REPORT_DIR = join(
  import.meta.dirname,
  "..",
  "test-results/lighthouse"
);
const SCORE_SCALE = 100;
const manifestSchema = z
  .array(
    z.object({
      jsonPath: z.string().endsWith(".report.json"),
    })
  )
  .nonempty();

const audit = z.object({
  displayValue: z.string().trim().min(1).optional(),
  numericValue: z.number().nonnegative(),
});
const category = z.object({ score: z.number().min(0).max(1) });
// Require the same metrics as lighthouserc.cjs. A missing score is not a pass.
const reportSchema = z.object({
  audits: z.object({
    "cumulative-layout-shift": audit,
    "first-contentful-paint": audit,
    interactive: audit,
    "largest-contentful-paint": audit,
    "speed-index": audit,
    "total-blocking-time": audit,
  }),
  categories: z.object({
    accessibility: category,
    "best-practices": category,
    performance: category,
    seo: category,
  }),
  fetchTime: z.iso.datetime(),
  finalDisplayedUrl: z.url().optional(),
  finalUrl: z.url().optional(),
  requestedUrl: z.url(),
});

function formatCategory({ score }: z.infer<typeof category>) {
  return Math.round(score * SCORE_SCALE);
}

function formatAudit({ displayValue, numericValue }: z.infer<typeof audit>) {
  return displayValue ?? String(numericValue);
}

function summaryRow(report: z.infer<typeof reportSchema>) {
  const { audits, categories } = report;
  const cells = [
    report.finalDisplayedUrl ?? report.finalUrl ?? report.requestedUrl,
    formatCategory(categories.performance),
    formatCategory(categories.accessibility),
    formatCategory(categories["best-practices"]),
    formatCategory(categories.seo),
    formatAudit(audits["first-contentful-paint"]),
    formatAudit(audits["largest-contentful-paint"]),
    formatAudit(audits["speed-index"]),
    formatAudit(audits["total-blocking-time"]),
    formatAudit(audits.interactive),
    formatAudit(audits["cumulative-layout-shift"]),
  ];
  return `| ${cells.join(" | ")} |`;
}

function summarizeLighthouseReports(
  reports: readonly z.infer<typeof reportSchema>[]
) {
  return [
    "## Lighthouse Performance",
    "",
    "Local Lighthouse snapshot using actual local Chrome timings, not throttled simulation. Bundle budgets remain the deterministic size guardrail.",
    "",
    "| URL | Perf | A11y | Best practices | SEO | FCP | LCP | Speed index | TBT | TTI | CLS |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...reports.map((report) => summaryRow(report)),
    "",
    "Targets: scored Lighthouse categories must be 100/100; FCP ≤ 0.5 s; LCP ≤ 1.2 s; Speed index ≤ 0.7 s; TBT ≤ 50 ms; TTI ≤ 1.0 s; CLS ≤ 0.01.",
  ].join("\n");
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function loadLighthouseReports(reportDir: string) {
  // LHCI rewrites the manifest but retains older timestamped report files.
  const manifest = manifestSchema.parse(
    readJson(join(reportDir, "manifest.json"))
  );
  return manifest.map(({ jsonPath }) =>
    reportSchema.parse(readJson(join(reportDir, basename(jsonPath))))
  );
}

if (import.meta.main) {
  const reports = loadLighthouseReports(process.argv[2] ?? DEFAULT_REPORT_DIR);
  console.log(summarizeLighthouseReports(reports));
}

export { loadLighthouseReports, summarizeLighthouseReports };
