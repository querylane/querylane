#!/usr/bin/env bun

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import process from "node:process";
import { z } from "zod";
import { isNonEmptyString } from "../../../src/lib/value-guards";

interface LighthouseAudit {
  displayValue?: unknown;
  numericValue?: unknown;
}

interface LighthouseCategory {
  score?: unknown;
}

interface LighthouseReportLike {
  audits?: unknown;
  categories?: unknown;
  fetchTime?: unknown;
  finalDisplayedUrl?: unknown;
  finalUrl?: unknown;
  requestedUrl?: unknown;
}

interface LighthouseSummaryRow {
  accessibility: string;
  bestPractices: string;
  cumulativeLayoutShift: string;
  fetchedAt: string;
  firstContentfulPaint: string;
  interactive: string;
  largestContentfulPaint: string;
  performance: string;
  seo: string;
  speedIndex: string;
  totalBlockingTime: string;
  url: string;
}

const DEFAULT_REPORT_DIR = "node_modules/.cache/lighthouse";
const SCORE_SCALE = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0
    ? value
    : undefined;
}

function getNumericScore(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

const readAudit: (
  report: LighthouseReportLike,
  auditId: string
) => LighthouseAudit | undefined = (report, auditId) => {
  if (!isRecord(report.audits)) {
    return undefined;
  }

  const audit = report.audits[auditId];

  return isRecord(audit) ? audit : undefined;
};

const readCategory: (
  report: LighthouseReportLike,
  categoryId: string
) => LighthouseCategory | undefined = (report, categoryId) => {
  if (!isRecord(report.categories)) {
    return undefined;
  }

  const category = report.categories[categoryId];

  return isRecord(category) ? category : undefined;
};

function formatCategoryScore(report: LighthouseReportLike, categoryId: string) {
  const score = getNumericScore(readCategory(report, categoryId)?.score);

  if (score === undefined) {
    return "-";
  }

  return String(Math.round(score * SCORE_SCALE));
}

function formatAuditValue(report: LighthouseReportLike, auditId: string) {
  const audit = readAudit(report, auditId);
  const displayValue = getString(audit?.displayValue);

  if (isNonEmptyString(displayValue)) {
    return displayValue;
  }

  const numericValue = getNumericScore(audit?.numericValue);

  if (numericValue === undefined) {
    return "-";
  }

  return String(numericValue);
}

function getReportUrl(report: LighthouseReportLike) {
  return (
    getString(report.finalDisplayedUrl) ??
    getString(report.finalUrl) ??
    getString(report.requestedUrl) ??
    "unknown URL"
  );
}

function toSummaryRow(report: LighthouseReportLike) {
  return {
    accessibility: formatCategoryScore(report, "accessibility"),
    bestPractices: formatCategoryScore(report, "best-practices"),
    cumulativeLayoutShift: formatAuditValue(report, "cumulative-layout-shift"),
    fetchedAt: getString(report.fetchTime) ?? "-",
    firstContentfulPaint: formatAuditValue(report, "first-contentful-paint"),
    interactive: formatAuditValue(report, "interactive"),
    largestContentfulPaint: formatAuditValue(
      report,
      "largest-contentful-paint"
    ),
    performance: formatCategoryScore(report, "performance"),
    seo: formatCategoryScore(report, "seo"),
    speedIndex: formatAuditValue(report, "speed-index"),
    totalBlockingTime: formatAuditValue(report, "total-blocking-time"),
    url: getReportUrl(report),
  } satisfies LighthouseSummaryRow;
}

function summarizeLighthouseReports(reports: readonly unknown[]) {
  const rows = reports.flatMap((report) =>
    isRecord(report) ? [toSummaryRow(report)] : []
  );

  if (rows.length === 0) {
    return [
      "## Lighthouse Performance",
      "",
      "No Lighthouse report JSON files were found.",
    ].join("\n");
  }

  const markdown = [
    "## Lighthouse Performance",
    "",
    "Local Lighthouse snapshot using actual local Chrome timings, not throttled simulation. Bundle budgets remain the deterministic size guardrail.",
    "",
    "| URL | Perf | A11y | Best practices | SEO | FCP | LCP | Speed index | TBT | TTI | CLS |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];

  for (const row of rows) {
    markdown.push(
      `| ${row.url} | ${row.performance} | ${row.accessibility} | ${row.bestPractices} | ${row.seo} | ${row.firstContentfulPaint} | ${row.largestContentfulPaint} | ${row.speedIndex} | ${row.totalBlockingTime} | ${row.interactive} | ${row.cumulativeLayoutShift} |`
    );
  }

  markdown.push(
    "",
    "Targets: scored Lighthouse categories must be 100/100; FCP ≤ 0.5 s; LCP ≤ 1.2 s; Speed index ≤ 0.7 s; TBT ≤ 50 ms; TTI ≤ 1.0 s; CLS ≤ 0.01."
  );

  return markdown.join("\n");
}

function reportFiles(reportDir: string) {
  const manifest = join(reportDir, "manifest.json");

  if (existsSync(manifest)) {
    const reports = z
      .array(z.object({ jsonPath: z.string().endsWith(".report.json") }))
      .min(1)
      .parse(JSON.parse(readFileSync(manifest, "utf8")));

    return reports.map(({ jsonPath }) => basename(jsonPath));
  }

  return readdirSync(reportDir, { withFileTypes: true }).flatMap((entry) =>
    entry.isFile() && entry.name.endsWith(".report.json") ? [entry.name] : []
  );
}

if (import.meta.main) {
  const directory = process.argv[2] ?? DEFAULT_REPORT_DIR;

  const reports = reportFiles(directory)
    .toSorted()
    .map((file) => {
      const report: unknown = JSON.parse(
        readFileSync(join(directory, file), "utf8")
      );

      return report;
    });

  console.log(summarizeLighthouseReports(reports));
}
