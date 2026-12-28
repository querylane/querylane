#!/usr/bin/env bun

import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { argv, env, exit, stderr, stdout } from "node:process";
import { z } from "zod";
import { isNonEmptyString } from "../src/lib/value-guards";

const doctorDiagnosticSchema = z.looseObject({
  category: z.string().optional(),
  filePath: z.string().optional(),
  line: z.number().int().optional(),
  message: z.string().optional(),
  rule: z.string().optional(),
  severity: z.string().optional(),
  tags: z.array(z.string()).optional(),
  title: z.string().optional(),
});
const projectSchema = z.object({
  analyzedFileCount: z.int().nonnegative(),
  scannedFileCount: z.int().nonnegative(),
  complete: z.boolean(),
  skippedChecks: z.array(z.string()),
  skippedCheckReasons: z.record(z.string(), z.string()).optional(),
});
const doctorReportSchema = z.object({
  mode: z.string(),
  reactDetected: z.boolean(),
  projects: z.array(projectSchema),
  skippedProjects: z.array(z.unknown()).optional(),
  ok: z.boolean(),
  error: z.string().nullable(),
  diagnostics: z.array(doctorDiagnosticSchema),
  summary: z.looseObject({
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
    affectedFileCount: z.number().int().nonnegative(),
    totalDiagnosticCount: z.number().int().nonnegative(),
  }),
});
const pullRequestEventSchema = z.looseObject({
  pull_request: z
    .looseObject({
      head: z.looseObject({ sha: z.string() }).optional(),
      number: z.number().int().positive(),
    })
    .optional(),
});
type DoctorReport = z.infer<typeof doctorReportSchema>;
type DoctorDiagnostic = z.infer<typeof doctorDiagnosticSchema>;

const COMMENT_MARKER = "<!-- react-doctor:summary -->";
const GITHUB_API_VERSION = "2022-11-28";
const GITHUB_JSON_MEDIA_TYPE = "application/vnd.github+json";
const MAX_COMMENT_DIAGNOSTICS = 20;
const SHORT_SHA_LENGTH = 7;
const runtimeEnv = new Map(Object.entries(env));

function getEnv(name: string) {
  return runtimeEnv.get(name);
}

function readPullRequestEvent() {
  const eventPath = getEnv("GITHUB_EVENT_PATH");
  if (!isNonEmptyString(eventPath)) {
    return null;
  }
  try {
    return pullRequestEventSchema.parse(
      JSON.parse(readFileSync(eventPath, "utf8"))
    );
  } catch (error) {
    stderr.write(`Could not read GitHub event payload: ${String(error)}\n`);
    return null;
  }
}

function readReport(rawOutput: string) {
  try {
    return doctorReportSchema.parse(JSON.parse(rawOutput));
  } catch (error) {
    stderr.write(
      `Could not parse React Doctor JSON output: ${String(error)}\n`
    );
    return null;
  }
}

function completedRequiredChecks(project: z.infer<typeof projectSchema>) {
  // Socket is advisory. Even when it times out, every file and every
  // local check (including partial lint workers) must be accounted for.
  const skipped = project.skippedChecks;
  return (
    project.analyzedFileCount > 0 &&
    project.analyzedFileCount === project.scannedFileCount &&
    (project.complete || skipped.includes("supply-chain")) &&
    skipped.every((name) => name === "supply-chain") &&
    Object.keys(project.skippedCheckReasons ?? {}).every(
      (name) => name === "supply-chain"
    )
  );
}

function scanFailure(report: DoctorReport, status: number | null) {
  if (
    report.mode !== "full" ||
    !report.reactDetected ||
    report.projects.length === 0 ||
    (report.skippedProjects?.length ?? 0) > 0 ||
    !report.projects.every(completedRequiredChecks)
  ) {
    return "Full scan incomplete";
  }
  if (report.summary.errorCount > 0 || report.summary.warningCount > 0) {
    return "Blocking diagnostics";
  }
  if (status !== 0 || !report.ok || report.error !== null) {
    return "Scan failed";
  }
  return null;
}

function escapeTableCell(value: string) {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function diagnosticFields(diagnostic: DoctorDiagnostic) {
  const lineSuffix =
    typeof diagnostic.line === "number" &&
    diagnostic.line !== 0 &&
    !Number.isNaN(diagnostic.line)
      ? `:${diagnostic.line}`
      : "";
  const location = isNonEmptyString(diagnostic.filePath)
    ? `${diagnostic.filePath}${lineSuffix}`
    : "unknown";
  const tags =
    diagnostic.tags && diagnostic.tags.length > 0
      ? diagnostic.tags.join(", ")
      : "none";
  return [
    diagnostic.severity ?? "unknown",
    diagnostic.rule ?? "unknown",
    tags,
    location,
    diagnostic.message ?? diagnostic.title ?? "",
  ];
}

function scanSummary(report: DoctorReport, failure: string | null) {
  const { summary } = report;
  const analyzedFiles = report.projects.reduce(
    (total, project) => total + project.analyzedFileCount,
    0
  );
  const skipped = new Set(
    report.projects.flatMap((project) => [
      ...project.skippedChecks,
      ...Object.keys(project.skippedCheckReasons ?? {}),
    ])
  );
  return [
    `React Doctor: ${failure ?? "found no new issues"}.`,
    `Analyzed files: ${analyzedFiles} · Errors: ${summary.errorCount} · Warnings: ${summary.warningCount} · Affected files: ${summary.affectedFileCount}`,
    ...(skipped.size > 0 ? [`Skipped checks: ${[...skipped].join(", ")}`] : []),
  ];
}

function renderMarkdown(
  summary: string[],
  diagnostics: DoctorDiagnostic[],
  commitSha: string | undefined
) {
  const lines = [COMMENT_MARKER, "", summary.join("\n\n")];

  if (diagnostics.length > 0) {
    lines.push(
      "",
      "| Severity | Rule | Tags | Location | Message |",
      "|---|---|---|---|---|",
      ...diagnostics.slice(0, MAX_COMMENT_DIAGNOSTICS).map(
        (value) =>
          `| ${diagnosticFields(value)
            .map((cell) => escapeTableCell(cell))
            .join(" | ")} |`
      )
    );
    if (diagnostics.length > MAX_COMMENT_DIAGNOSTICS) {
      lines.push(
        "",
        `Showing ${MAX_COMMENT_DIAGNOSTICS} of ${diagnostics.length} diagnostics. See CI logs for the rest.`
      );
    }
  }

  const commitSuffix = isNonEmptyString(commitSha)
    ? ` for commit \`${commitSha.slice(0, SHORT_SHA_LENGTH)}\``
    : "";
  lines.push(
    "",
    `<sub>Reviewed by [React Doctor](https://react.doctor)${commitSuffix}.</sub>`
  );

  return `${lines.join("\n")}\n`;
}

function buildHeaders(token: string) {
  const headers = new Headers();
  headers.set("Accept", GITHUB_JSON_MEDIA_TYPE);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Content-Type", "application/json");
  headers.set("X-GitHub-Api-Version", GITHUB_API_VERSION);
  return headers;
}

async function githubRequest(
  path: string,
  options: {
    body?: unknown;
    method?: string;
    token: string;
  }
) {
  const apiUrl = getEnv("GITHUB_API_URL") ?? "https://api.github.com";
  const requestInit: RequestInit = {
    headers: buildHeaders(options.token),
    method: options.method ?? "GET",
  };
  if (Boolean(options.body)) {
    requestInit.body = JSON.stringify(options.body);
  }
  const response = await fetch(`${apiUrl}${path}`, requestInit);
  if (!response.ok) {
    throw new Error(
      `GitHub API ${options.method ?? "GET"} ${path} failed: ${response.status} ${await response.text()}`
    );
  }
  const payload: unknown = await response.json();
  return payload;
}

function buildRunUrl(repository: string) {
  const serverUrl = getEnv("GITHUB_SERVER_URL");
  const runId = getEnv("GITHUB_RUN_ID");
  return isNonEmptyString(serverUrl) &&
    typeof runId === "string" &&
    runId.length > 0
    ? `${serverUrl}/${repository}/actions/runs/${runId}`
    : undefined;
}

function commitStatus(failure: string | null) {
  return {
    context: "React Doctor",
    description: failure ?? "Full frontend scan passed",
    state: failure === null ? "success" : "failure",
  };
}

async function publishGitHubResult({
  commitSha,
  failure,
  markdown,
  pullNumber,
}: {
  commitSha: string | undefined;
  failure: string | null;
  markdown: string;
  pullNumber: number | undefined;
}) {
  const token = getEnv("GITHUB_TOKEN");
  const repository = getEnv("GITHUB_REPOSITORY");
  if (
    !(isNonEmptyString(token) && isNonEmptyString(repository)) ||
    pullNumber === undefined
  ) {
    return;
  }

  const [owner, repo] = repository.split("/");
  if (!(isNonEmptyString(owner) && isNonEmptyString(repo))) {
    throw new TypeError(
      "GITHUB_REPOSITORY must contain an owner and repository"
    );
  }
  const comments = z
    .array(
      z.looseObject({
        body: z.string().optional(),
        id: z.number().int().positive(),
      })
    )
    .parse(
      await githubRequest(
        `/repos/${owner}/${repo}/issues/${pullNumber}/comments?per_page=100`,
        { token }
      )
    );
  const existingComment = comments.find(
    (comment) => comment.body?.includes(COMMENT_MARKER) === true
  );
  await githubRequest(
    existingComment
      ? `/repos/${owner}/${repo}/issues/comments/${existingComment.id}`
      : `/repos/${owner}/${repo}/issues/${pullNumber}/comments`,
    {
      body: { body: markdown },
      method: existingComment ? "PATCH" : "POST",
      token,
    }
  );

  if (isNonEmptyString(commitSha)) {
    await githubRequest(`/repos/${owner}/${repo}/statuses/${commitSha}`, {
      body: {
        ...commitStatus(failure),
        target_url: buildRunUrl(repository),
      },
      method: "POST",
      token,
    });
  }
}

const result = spawnSync(
  "bun",
  [
    "react-doctor",
    ".",
    "-y",
    "--scope",
    "full",
    "--blocking",
    "warning",
    "--no-respect-inline-disables",
    "--supply-chain",
    "--no-score",
    "--json",
    "--json-compact",
  ],
  {
    encoding: "utf-8",
  }
);

if (result.stderr) {
  stderr.write(result.stderr);
}

const doctorReport = readReport(result.stdout);
if (!doctorReport) {
  stdout.write(result.stdout);
  exit(1);
}
const scanError = scanFailure(doctorReport, result.status);
const overview = scanSummary(doctorReport, scanError);
stdout.write(`${overview.join("\n")}\n`);
for (const diagnostic of doctorReport.diagnostics) {
  stdout.write(`${diagnosticFields(diagnostic).join(" · ")}\n`);
}
if (!argv.includes("--publish")) {
  exit(scanError === null ? 0 : 1);
}

const event = readPullRequestEvent();
const headCommitSha = event?.pull_request?.head?.sha ?? getEnv("GITHUB_SHA");
const summaryMarkdown = renderMarkdown(
  overview,
  doctorReport.diagnostics,
  headCommitSha
);
const stepSummaryPath = getEnv("GITHUB_STEP_SUMMARY");
if (isNonEmptyString(stepSummaryPath)) {
  appendFileSync(stepSummaryPath, summaryMarkdown);
}

try {
  await publishGitHubResult({
    commitSha: headCommitSha,
    failure: scanError,
    markdown: summaryMarkdown,
    pullNumber: event?.pull_request?.number,
  });
} catch (error) {
  stderr.write(
    `Could not publish React Doctor GitHub result: ${String(error)}\n`
  );
  exit(1);
}

exit(scanError === null ? 0 : 1);
