#!/usr/bin/env bun

import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { argv, env, exit, stderr, stdout } from "node:process";
import { z } from "zod";
import { isNonEmptyString } from "../../src/lib/value-guards";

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

const doctorReportSchema = z.looseObject({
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
    score: z.number().nullable().optional(),
    scoreLabel: z.string().nullable().optional(),
  }),
  version: z.string().optional(),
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

const getEnv = (name: string) => runtimeEnv.get(name);

const readPullRequestEvent = () => {
  const eventPath = getEnv("GITHUB_EVENT_PATH");

  if (!isNonEmptyString(eventPath)) {
    return null;
  }

  try {
    return pullRequestEventSchema.parse(
      JSON.parse(readFileSync(eventPath, "utf-8"))
    );
  } catch (error) {
    stderr.write(`Could not read GitHub event payload: ${String(error)}\n`);

    return null;
  }
};

const readReport = (rawOutput: string) => {
  try {
    return doctorReportSchema.parse(JSON.parse(rawOutput));
  } catch (error) {
    throw new Error("Could not parse React Doctor JSON output", {
      cause: error,
    });
  }
};

const completedRequiredChecks = (project: z.infer<typeof projectSchema>) => {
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
};

const summarize = (report: DoctorReport) => {
  const { summary, diagnostics } = report;
  const { score } = summary;
  const label = summary.scoreLabel;

  const analyzed = report.projects.reduce(
    (total, project) => total + project.analyzedFileCount,
    0
  );

  const skipped = new Set(
    report.projects.flatMap((project) => [
      ...project.skippedChecks,
      ...Object.keys(project.skippedCheckReasons ?? {}),
    ])
  );

  const scoreText =
    typeof score === "number"
      ? `${score} / 100 ${label ?? ""}`.trim()
      : undefined;

  const { errorCount, warningCount, totalDiagnosticCount } = summary;

  return {
    ...summary,
    diagnostics,
    scoreText,
    analyzed,
    skipped,
    hasIssues:
      errorCount > 0 ||
      warningCount > 0 ||
      totalDiagnosticCount > 0 ||
      diagnostics.length > 0,
  };
};

const escapeTableCell = (value: string) =>
  value.replaceAll("|", "\\|").replaceAll("\n", " ");

const renderDiagnostic = (diagnostic: DoctorDiagnostic) => {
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

  return `| ${escapeTableCell(diagnostic.severity ?? "unknown")} | ${escapeTableCell(diagnostic.rule ?? "unknown")} | ${escapeTableCell(tags)} | ${escapeTableCell(location)} | ${escapeTableCell(diagnostic.message ?? diagnostic.title ?? "")} |`;
};

const renderMarkdown = (
  summary: ReturnType<typeof summarize>,
  headline: string,
  commitSha?: string
) => {
  const lines = [
    COMMENT_MARKER,
    "",
    `**React Doctor** ${headline}`,
    "",
    `Analyzed files: ${summary.analyzed}`,
    ...(summary.skipped.size > 0
      ? [`Skipped checks: ${[...summary.skipped].join(", ")}`]
      : []),
    ...(isNonEmptyString(summary.scoreText)
      ? [`Score: **${summary.scoreText}**`]
      : []),
    `Errors: **${summary.errorCount}** · Warnings: **${summary.warningCount}** · Affected files: **${summary.affectedFileCount}**`,
  ];

  if (summary.diagnostics.length > 0) {
    lines.push(
      "",
      "| Severity | Rule | Tags | Location | Message |",
      "|---|---|---|---|---|",
      ...summary.diagnostics
        .slice(0, MAX_COMMENT_DIAGNOSTICS)
        .map((value) => renderDiagnostic(value))
    );

    if (summary.diagnostics.length > MAX_COMMENT_DIAGNOSTICS) {
      lines.push(
        "",
        `Showing ${MAX_COMMENT_DIAGNOSTICS} of ${summary.diagnostics.length} diagnostics. See CI logs for the rest.`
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
};

const evaluateDoctorOutput = (
  result: { stdout: string; status: number | null },
  commitSha?: string
) => {
  const report = readReport(result.stdout);
  const summary = summarize(report);

  const complete =
    report.mode === "full" &&
    report.reactDetected &&
    report.projects.length > 0 &&
    (report.skippedProjects?.length ?? 0) === 0 &&
    report.projects.every(completedRequiredChecks);

  const passed =
    complete &&
    result.status === 0 &&
    report.ok &&
    report.error === null &&
    !summary.hasIssues;

  let headline = "could not complete the check. See the workflow logs.";

  if (passed) {
    headline = "found no new issues. 🎉";
  } else if (!complete) {
    headline = "could not complete the full scan.";
  } else if (summary.hasIssues) {
    headline = "found blocking diagnostics.";
  }

  return {
    markdown: renderMarkdown(summary, headline, commitSha),
    state: passed ? "success" : "failure",
    description:
      passed || summary.hasIssues
        ? `${summary.errorCount} errors, ${summary.warningCount} warnings`
        : "React Doctor did not complete",
  };
};

const buildHeaders = (token: string) => {
  const headers = new Headers();

  headers.set("Accept", GITHUB_JSON_MEDIA_TYPE);

  headers.set("Authorization", `Bearer ${token}`);

  headers.set("Content-Type", "application/json");

  headers.set("X-GitHub-Api-Version", GITHUB_API_VERSION);

  return headers;
};

const githubRequest = async (
  path: string,
  options: {
    body?: unknown;
    method?: string;
    token: string;
  }
) => {
  const apiUrl = getEnv("GITHUB_API_URL") ?? "https://api.github.com";

  const requestInit: RequestInit = {
    headers: buildHeaders(options.token),
    method: options.method ?? "GET",
  };

  if (options.body !== undefined) {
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
};

const buildRunUrl = (repository: string) => {
  const serverUrl = getEnv("GITHUB_SERVER_URL");
  const runId = getEnv("GITHUB_RUN_ID");

  return isNonEmptyString(serverUrl) &&
    typeof runId === "string" &&
    runId.length > 0
    ? `${serverUrl}/${repository}/actions/runs/${runId}`
    : undefined;
};

const publishGitHubResult = async (
  result: ReturnType<typeof evaluateDoctorOutput>,
  pullNumber: number | undefined,
  commitSha: string | undefined
) => {
  const token = getEnv("GITHUB_TOKEN");
  const repository = getEnv("GITHUB_REPOSITORY");

  if (
    !(
      isNonEmptyString(token) &&
      typeof repository === "string" &&
      repository.length > 0 &&
      typeof pullNumber === "number" &&
      pullNumber !== 0 &&
      !Number.isNaN(pullNumber)
    )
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
      body: { body: result.markdown },
      method: existingComment ? "PATCH" : "POST",
      token,
    }
  );

  if (isNonEmptyString(commitSha)) {
    await githubRequest(`/repos/${owner}/${repo}/statuses/${commitSha}`, {
      body: {
        context: "React Doctor",
        description: result.description,
        state: result.state,
        target_url: buildRunUrl(repository),
      },
      method: "POST",
      token,
    });
  }
};

if (import.meta.main) {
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

  const publish = argv.includes("--publish");
  const event = publish ? readPullRequestEvent() : null;
  const headCommitSha = event?.pull_request?.head?.sha ?? getEnv("GITHUB_SHA");
  const check = evaluateDoctorOutput(result, headCommitSha);
  const stepSummaryPath = getEnv("GITHUB_STEP_SUMMARY");

  if (publish && isNonEmptyString(stepSummaryPath)) {
    appendFileSync(stepSummaryPath, check.markdown);
  }

  stdout.write(check.markdown);

  if (publish) {
    await publishGitHubResult(
      check,
      event?.pull_request?.number,
      headCommitSha
    );
  }

  exit(check.state === "success" ? 0 : 1);
}

export { evaluateDoctorOutput };
