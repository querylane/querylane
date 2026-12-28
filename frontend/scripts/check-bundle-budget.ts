import { existsSync, readdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, posix, resolve } from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import { brotliCompress, gzipSync } from "node:zlib";
import { z } from "zod";
import { isNonEmptyString } from "../src/lib/value-guards";
import { isAgentToolsModulePath } from "./agent-bundle-contract";

const BYTES_PER_KIB = 1024;
const MAX_BROTLI_JOBS = 8;
const compressBrotli = promisify(brotliCompress);
const SCRIPT_DIR = import.meta.dirname;
const DIST_DIR = join(SCRIPT_DIR, "..", "dist");
const INDEX_HTML_PATH = join(DIST_DIR, "index.html");
const BUILD_ASSET_EXTENSION_PATTERN = /\.(?:html|css|js)$/u;
const LEADING_SLASH_PATTERN = /^\//u;
// Monitoring charts use SVG and compact numeric scales. Adding another
// capability requires an intentional budget/contract update, not an implicit
// dependency from a barrel or adapter import. D3 used by React Flow is separate.
const UNUSED_CHART_CAPABILITY_PATTERN =
  /node_modules\/(?:@tanstack\/charts\/dist\/(?:canvas|motion|spring)[./-]|d3-scale\/)/u;
const DEVELOPMENT_PROFILER_PATTERN =
  /(?:^|[/@])(?:react-scan|bippy)(?:[./@-]|$)/u;
const MAX_ASYNC_SCRIPT_GZIP_KIB = 130;
// WebMCP registration and the configuration-only review share one cap.
// Separate compression adds ~0.5 KiB combined, but keeps the 5.2 KiB review
// off other routes. Eager hooks and adapters remain charged to core.
const MAX_DEFERRED_AGENT_TOOLS_GZIP_KIB = 23.5;
const MAX_DEFERRED_VISUALIZATION_GZIP_KIB = 91;
const MAX_DEFERRED_SQL_HIGHLIGHTER_GZIP_KIB = 90;
// CodeMirror (+ lang-sql, lezer), sql-formatter and the UI SDK resizer
// only load on the SQL workbench route, so they are split out and guarded
// separately from core.
// 203 (was 200): align CodeMirror/Lezer singletons after the security lock refresh.
// Measured with Bun 1.4.3: 201.3 KiB. Initial/largest-chunk caps are unchanged.
// 205 (was 203): latest sql-formatter and panel releases add deferred code.
// Paired Bun 1.4.4 builds: SQL editor 199.3 -> 203.5 KiB gzip.
// 206 (was 205): proposed allowance for lossless SQL result display sorting.
// Paired Bun 1.4.4 builds of this rebased PR: 204.8 -> 205.1 KiB gzip.
// Core, initial-load and largest-async caps remain unchanged.
const MAX_DEFERRED_SQL_EDITOR_GZIP_KIB = 206;
// TanStack Charts is lazy-loaded and only pulled in on the instance
// overview metrics panel, so it is split out and guarded separately from core.
// 145 (was 140): the console-pages chunk shares these sources and also grew
// with the instance health section redesign.
const MAX_DEFERRED_CHARTS_GZIP_KIB = 145;
const MAX_INITIAL_GZIP_KIB = 450;
const MAX_INITIAL_SCRIPT_GZIP_KIB = 400;
// 975 (was 970): the data explorer's grid interaction layer became a shared
// ResultDataGrid chunk used by the SQL workbench too (~3 KiB of optional
// capability props and chunk overhead; the logic itself did not grow).
// 970 (was 960): main sat at 959.8; the SQL workbench adds ~6.5 KiB of
// shared code (its icons in ui-vendor, field/resizable wrappers in
// shared-ui, the route stub). Its own sources, CodeMirror, sql-formatter and
// the UI SDK resizer are guarded by the deferred SQL editor budget.
// 960 (was 950): the instance overview metrics/health work landed at 950.2,
// exactly at the previous line. Deferred database visualization chunks are
// split out and guarded by a separate feature budget.
// 1010 (was 975): Base UI 1.9.0's filterable facets, native database
// combobox, and gesture-enabled mobile Drawer add ~34 KiB gzip to deferred UI.
// Measured core: 971.6 -> 1005.8 KiB; initial stays ~325 KiB (budget: 450).
// 1015 (was 1010): approved +5 KiB for the lazy-loaded SQL plan explorer.
// Measured core: 1013.6 KiB; initial: 334.4 KiB (+0.5, budget unchanged).
// 1018 (was 1015): accessible SQL tabs and complete, row-linked label errors.
// Measured core: 1013.8 -> 1016.6 KiB; initial remains 334.3 KiB.
// 1024 (was 1018): validated persisted drafts, fail-closed forms and explicit
// runtime guards. Measured with Bun 1.4.3: 1022.5 KiB, keeping similar headroom.
// 1027 (was 1024): port plan search, findings and ranked timing onto the spatial
// workspace. Paired Bun 1.4.4 builds: main 1023.8 -> 1025.9 KiB core gzip.
// No new dependencies; initial, SQL editor and largest-async caps are unchanged.
// 1043 (was 1027): approved latest-dependency refresh, primarily the grid.
// Paired Bun 1.4.4 builds: core 1025.9 -> 1040.7 KiB gzip (+1.4%).
// Initial-load and largest-async caps stay unchanged.
// 1045 (was 1043): approved dependency refresh on current main measures
// 1043.3 KiB core gzip with Bun 1.4.4 on both macOS and Linux CI.
// 1050 (was 1045): shareable list sorting and layout state. No new dependencies;
// initial-load, SQL-editor and largest-async caps stay unchanged.
// 1090 (was 1050): approved Base UI foundation plus UI SDK enhancements.
// Bun 1.4.4 measures 1086.5 KiB after sharing both libraries in ui-vendor
// (1104.0 KiB before removing duplication). Previous SDK-only core: 1046.6 KiB.
// Initial is 368.9 KiB; initial, async, SQL, agent and route/latency caps stay put.
// 1100 (was 1090): SDK Token Input for Data Explorer list filters.
// Paired Bun 1.4.4 builds: 1089.3 -> 1099.1 KiB core gzip.
// All other caps and chunk accounting stay unchanged.
// 1105 (was 1100): redesigned instance and database overview pages (shared
// card kit, storage-by-schema hero, KPI tiles). Paired builds: 1097.1 ->
// 1101.6 KiB core gzip. No new dependencies; all other caps stay unchanged.
const MAX_TOTAL_GZIP_KIB = 1105;

interface BundleBudgetAsset {
  brotli: number;
  gzip: number;
  path: string;
  raw: number;
}

interface BundleBudgetStats {
  allAssets: BundleBudgetAsset[];
  asyncScripts: BundleBudgetAsset[];
  chartContractViolations: string[];
  coreAssets: BundleBudgetAsset[];
  coreTotalBrotli: number;
  coreTotalGzip: number;
  coreTotalRaw: number;
  deferredAgentToolsAssets: BundleBudgetAsset[];
  deferredAgentToolsGzip: number;
  deferredChartsAssets: BundleBudgetAsset[];
  deferredChartsBrotli: number;
  deferredChartsGzip: number;
  deferredChartsRaw: number;
  deferredSqlEditorAssets: BundleBudgetAsset[];
  deferredSqlEditorBrotli: number;
  deferredSqlEditorGzip: number;
  deferredSqlEditorRaw: number;
  deferredSqlHighlighterAssets: BundleBudgetAsset[];
  deferredSqlHighlighterBrotli: number;
  deferredSqlHighlighterGzip: number;
  deferredSqlHighlighterRaw: number;
  deferredVisualizationAssets: BundleBudgetAsset[];
  deferredVisualizationBrotli: number;
  deferredVisualizationGzip: number;
  deferredVisualizationRaw: number;
  initialAssets: BundleBudgetAsset[];
  initialBrotli: number;
  initialGzip: number;
  initialRaw: number;
  initialRequestCount: number;
  initialScriptBrotli: number;
  initialScriptGzip: number;
  initialScriptRaw: number;
  maxAsyncScript: BundleBudgetAsset | undefined;
  productionContractViolations: string[];
  totalBrotli: number;
  totalGzip: number;
  totalRaw: number;
}

interface CollectBundleBudgetStatsInput {
  distDir?: string | undefined;
  indexHtmlPath?: string | undefined;
}

const budgets = {
  maxAsyncScriptGzipBytes: MAX_ASYNC_SCRIPT_GZIP_KIB * BYTES_PER_KIB,
  maxDeferredAgentToolsGzipBytes:
    MAX_DEFERRED_AGENT_TOOLS_GZIP_KIB * BYTES_PER_KIB,
  maxDeferredChartsGzipBytes: MAX_DEFERRED_CHARTS_GZIP_KIB * BYTES_PER_KIB,
  maxDeferredSqlEditorGzipBytes:
    MAX_DEFERRED_SQL_EDITOR_GZIP_KIB * BYTES_PER_KIB,
  maxDeferredSqlHighlighterGzipBytes:
    MAX_DEFERRED_SQL_HIGHLIGHTER_GZIP_KIB * BYTES_PER_KIB,
  maxDeferredVisualizationGzipBytes:
    MAX_DEFERRED_VISUALIZATION_GZIP_KIB * BYTES_PER_KIB,
  maxInitialGzipBytes: MAX_INITIAL_GZIP_KIB * BYTES_PER_KIB,
  maxInitialScriptGzipBytes: MAX_INITIAL_SCRIPT_GZIP_KIB * BYTES_PER_KIB,
  maxTotalGzipBytes: MAX_TOTAL_GZIP_KIB * BYTES_PER_KIB,
};

const kib = (bytes: number) => bytes / BYTES_PER_KIB;
const formatKiB = (bytes: number) => `${kib(bytes).toFixed(1)} KiB`;

function allBuildAssets(directory: string, prefix = ""): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    const absolutePath = join(directory, entry.name);

    if (entry.isDirectory()) {
      return allBuildAssets(absolutePath, relativePath);
    }
    return BUILD_ASSET_EXTENSION_PATTERN.test(entry.name) ? [relativePath] : [];
  });
}

async function measureBuildAssets(distDir: string) {
  const paths = allBuildAssets(distDir);
  const entries = paths.entries();
  const assets: BundleBudgetAsset[] = [];

  // Bound Brotli memory and retain file order regardless of completion order.
  async function measureNext(): Promise<void> {
    const entry = entries.next();
    if (entry.done === true) {
      return;
    }
    const [index, path] = entry.value;
    const contents = readFileSync(join(distDir, path));
    const brotli = await compressBrotli(contents);
    assets[index] = {
      path,
      brotli: brotli.byteLength,
      gzip: gzipSync(contents).byteLength,
      raw: contents.byteLength,
    };
    await measureNext();
  }

  const concurrency = Math.min(
    availableParallelism(),
    MAX_BROTLI_JOBS,
    paths.length
  );
  await Promise.all(Array.from({ length: concurrency }, measureNext));
  return assets;
}

function initialAssetPaths(indexHtml: string): string[] {
  const files: string[] = [];
  for (const match of indexHtml.matchAll(
    /<(?:script|link)\b[^>]+(?:src|href)="(?<capture1>[^"]+)"/gu
  )) {
    const [, assetPath] = match;
    if (!isNonEmptyString(assetPath)) {
      continue;
    }
    if (assetPath.startsWith("http://") || assetPath.startsWith("https://")) {
      continue;
    }
    if (!(assetPath.endsWith(".js") || assetPath.endsWith(".css"))) {
      continue;
    }
    files.push(posix.normalize(assetPath.replace(LEADING_SLASH_PATTERN, "")));
  }
  return files;
}

function sourceMapSources(distDir: string, relativePath: string): string[] {
  if (!relativePath.endsWith(".js")) {
    return [];
  }
  const sourceMapPath = join(distDir, `${relativePath}.map`);
  if (!existsSync(sourceMapPath)) {
    return [];
  }
  const sourceMap = z
    .looseObject({ sources: z.array(z.string()) })
    .parse(JSON.parse(readFileSync(sourceMapPath, "utf-8")));
  return sourceMap.sources;
}

function productionContractViolations(
  distDir: string,
  indexHtml: string,
  assets: readonly BundleBudgetAsset[]
): string[] {
  const violations: string[] = [];
  for (const match of indexHtml.matchAll(
    /<script\b[^>]+src=["'](?<source>[^"']+)["']/gu
  )) {
    const source = match.groups?.["source"];
    if (source !== undefined && DEVELOPMENT_PROFILER_PATTERN.test(source)) {
      violations.push(`Development profiler script in index.html: ${source}`);
    }
  }
  return [
    ...violations,
    ...assets.flatMap((asset) =>
      productionAssetViolations(distDir, asset.path)
    ),
  ];
}

function productionAssetViolations(distDir: string, path: string): string[] {
  const violations = DEVELOPMENT_PROFILER_PATTERN.test(path)
    ? [`Development profiler asset: ${path}`]
    : [];
  for (const source of sourceMapSources(distDir, path)) {
    if (DEVELOPMENT_PROFILER_PATTERN.test(source.replaceAll("\\", "/"))) {
      violations.push(`Development profiler in ${path}: ${source}`);
    }
  }
  return violations;
}

function isDeferredAgentToolsAsset(distDir: string, relativePath: string) {
  if (!relativePath.startsWith("static/js/async/agent-tools.")) {
    return false;
  }
  const sources = sourceMapSources(distDir, relativePath).flatMap((source) => {
    const normalized = source.replaceAll("\\", "/");
    return normalized.includes("src/") || normalized.includes("node_modules/")
      ? [normalized]
      : [];
  });
  return (
    sources.length > 0 &&
    sources.every((source) => isAgentToolsModulePath(source))
  );
}

function initialAgentViolations(
  distDir: string,
  assets: BundleBudgetAsset[],
  initial: Set<string>
) {
  return assets.flatMap((asset) => {
    if (!initial.has(asset.path)) {
      return [];
    }
    return sourceMapSources(distDir, asset.path).some((source) =>
      isAgentToolsModulePath(source)
    )
      ? [`Agent tools must stay out of the initial download: ${asset.path}`]
      : [];
  });
}

function isDeferredVisualizationAsset(distDir: string, relativePath: string) {
  return sourceMapSources(distDir, relativePath).some((source) => {
    const normalizedSource = source.replaceAll("\\", "/");
    return (
      normalizedSource.includes("node_modules/@xyflow/") ||
      normalizedSource.includes("src/features/database-visualization/")
    );
  });
}

function isDeferredChartsAsset(distDir: string, relativePath: string) {
  return sourceMapSources(distDir, relativePath).some((source) => {
    const normalizedSource = source.replaceAll("\\", "/");
    // Match only the lazily-imported chart modules, never the whole charts
    // directory: the eager lazy-boundary (metric-chart.tsx) and range picker
    // are bundled into the console-pages route chunk, and matching them would
    // silently exclude that entire chunk from the core budget.
    return (
      normalizedSource.includes("node_modules/@tanstack/charts/") ||
      normalizedSource.includes("src/components/charts/metric-time-chart") ||
      normalizedSource.includes("src/components/charts/sparkline-chart")
    );
  });
}

function isDeferredSqlEditorAsset(distDir: string, relativePath: string) {
  return sourceMapSources(distDir, relativePath).some((source) => {
    const normalizedSource = source.replaceAll("\\", "/");
    return (
      normalizedSource.includes("node_modules/@codemirror/") ||
      normalizedSource.includes("node_modules/@lezer/") ||
      normalizedSource.includes("node_modules/sql-formatter/") ||
      normalizedSource.includes("src/features/sql-workbench/")
    );
  });
}

function isDeferredSqlHighlighterAsset(distDir: string, relativePath: string) {
  return sourceMapSources(distDir, relativePath).some((source) => {
    const normalizedSource = source.replaceAll("\\", "/");
    return (
      normalizedSource.includes("node_modules/@shikijs/") ||
      normalizedSource.includes("node_modules/shiki/")
    );
  });
}

async function collectBundleBudgetStats({
  distDir = DIST_DIR,
  indexHtmlPath = INDEX_HTML_PATH,
}: CollectBundleBudgetStatsInput = {}): Promise<BundleBudgetStats> {
  if (!existsSync(indexHtmlPath)) {
    throw new Error("Missing dist/index.html. Run `bun run build` first.");
  }

  const indexHtml = readFileSync(indexHtmlPath, "utf-8");
  const files = initialAssetPaths(indexHtml);
  const allAssets = await measureBuildAssets(distDir);
  const assetsByPath = new Map(allAssets.map((asset) => [asset.path, asset]));
  const initialAssets = files.map((path) => {
    const asset = assetsByPath.get(path);
    if (asset === undefined) {
      throw new Error(`Missing initial bundle asset: ${path}`);
    }
    return asset;
  });
  const deferredVisualizationAssets = allAssets.filter((asset) =>
    isDeferredVisualizationAsset(distDir, asset.path)
  );
  const deferredVisualizationPaths = new Set(
    deferredVisualizationAssets.map((asset) => asset.path)
  );
  const deferredSqlHighlighterAssets = allAssets.filter((asset) =>
    isDeferredSqlHighlighterAsset(distDir, asset.path)
  );
  const deferredSqlHighlighterPaths = new Set(
    deferredSqlHighlighterAssets.map((asset) => asset.path)
  );
  const deferredChartsAssets = allAssets.filter((asset) =>
    isDeferredChartsAsset(distDir, asset.path)
  );
  const deferredChartsPaths = new Set(
    deferredChartsAssets.map((asset) => asset.path)
  );
  const deferredSqlEditorAssets = allAssets.filter((asset) =>
    isDeferredSqlEditorAsset(distDir, asset.path)
  );
  const deferredSqlEditorPaths = new Set(
    deferredSqlEditorAssets.map((asset) => asset.path)
  );
  const deferredAgentToolsAssets = allAssets.filter((asset) =>
    isDeferredAgentToolsAsset(distDir, asset.path)
  );
  const deferredAgentToolsPaths = new Set(
    deferredAgentToolsAssets.map((asset) => asset.path)
  );
  const deferredAgentToolsGzip = deferredAgentToolsAssets.reduce(
    (sum, asset) => sum + asset.gzip,
    0
  );
  const coreAssets = allAssets.filter(
    (asset) =>
      !(
        deferredAgentToolsPaths.has(asset.path) ||
        deferredVisualizationPaths.has(asset.path) ||
        deferredSqlHighlighterPaths.has(asset.path) ||
        deferredChartsPaths.has(asset.path) ||
        deferredSqlEditorPaths.has(asset.path)
      )
  );
  const initialPaths = new Set(files);
  const chartContractViolations = allAssets.flatMap((asset) => {
    const violations: string[] = [];
    if (initialPaths.has(asset.path) && deferredChartsPaths.has(asset.path)) {
      violations.push(`Chart runtime must stay deferred: ${asset.path}`);
    }
    for (const source of sourceMapSources(distDir, asset.path)) {
      if (UNUSED_CHART_CAPABILITY_PATTERN.test(source.replaceAll("\\", "/"))) {
        violations.push(`Unused chart capability in ${asset.path}: ${source}`);
      }
    }
    return violations;
  });
  const asyncScripts = allAssets.filter(
    (asset) => asset.path.endsWith(".js") && !initialPaths.has(asset.path)
  );

  const initialGzip = initialAssets.reduce((sum, asset) => sum + asset.gzip, 0);
  const initialBrotli = initialAssets.reduce(
    (sum, asset) => sum + asset.brotli,
    0
  );
  const initialRaw = initialAssets.reduce((sum, asset) => sum + asset.raw, 0);
  const initialScriptGzip = initialAssets
    .filter((asset) => asset.path.endsWith(".js"))
    .reduce((sum, asset) => sum + asset.gzip, 0);
  const initialScriptBrotli = initialAssets
    .filter((asset) => asset.path.endsWith(".js"))
    .reduce((sum, asset) => sum + asset.brotli, 0);
  const initialScriptRaw = initialAssets
    .filter((asset) => asset.path.endsWith(".js"))
    .reduce((sum, asset) => sum + asset.raw, 0);
  const [maxAsyncScript] = asyncScripts.toSorted((a, b) => b.gzip - a.gzip);
  const totalGzip = allAssets.reduce((sum, asset) => sum + asset.gzip, 0);
  const totalBrotli = allAssets.reduce((sum, asset) => sum + asset.brotli, 0);
  const totalRaw = allAssets.reduce((sum, asset) => sum + asset.raw, 0);
  const coreTotalGzip = coreAssets.reduce((sum, asset) => sum + asset.gzip, 0);
  const coreTotalBrotli = coreAssets.reduce(
    (sum, asset) => sum + asset.brotli,
    0
  );
  const coreTotalRaw = coreAssets.reduce((sum, asset) => sum + asset.raw, 0);
  const deferredVisualizationGzip = deferredVisualizationAssets.reduce(
    (sum, asset) => sum + asset.gzip,
    0
  );
  const deferredVisualizationBrotli = deferredVisualizationAssets.reduce(
    (sum, asset) => sum + asset.brotli,
    0
  );
  const deferredVisualizationRaw = deferredVisualizationAssets.reduce(
    (sum, asset) => sum + asset.raw,
    0
  );
  const deferredSqlHighlighterGzip = deferredSqlHighlighterAssets.reduce(
    (sum, asset) => sum + asset.gzip,
    0
  );
  const deferredSqlHighlighterBrotli = deferredSqlHighlighterAssets.reduce(
    (sum, asset) => sum + asset.brotli,
    0
  );
  const deferredChartsGzip = deferredChartsAssets.reduce(
    (sum, asset) => sum + asset.gzip,
    0
  );
  const deferredChartsBrotli = deferredChartsAssets.reduce(
    (sum, asset) => sum + asset.brotli,
    0
  );
  const deferredChartsRaw = deferredChartsAssets.reduce(
    (sum, asset) => sum + asset.raw,
    0
  );
  const deferredSqlEditorGzip = deferredSqlEditorAssets.reduce(
    (sum, asset) => sum + asset.gzip,
    0
  );
  const deferredSqlEditorBrotli = deferredSqlEditorAssets.reduce(
    (sum, asset) => sum + asset.brotli,
    0
  );
  const deferredSqlEditorRaw = deferredSqlEditorAssets.reduce(
    (sum, asset) => sum + asset.raw,
    0
  );
  const deferredSqlHighlighterRaw = deferredSqlHighlighterAssets.reduce(
    (sum, asset) => sum + asset.raw,
    0
  );

  return {
    allAssets,
    asyncScripts,
    chartContractViolations,
    productionContractViolations: [
      ...productionContractViolations(distDir, indexHtml, allAssets),
      ...initialAgentViolations(distDir, allAssets, initialPaths),
    ],
    deferredAgentToolsAssets,
    deferredAgentToolsGzip,
    coreAssets,
    coreTotalBrotli,
    coreTotalGzip,
    coreTotalRaw,
    deferredChartsAssets,
    deferredChartsBrotli,
    deferredChartsGzip,
    deferredChartsRaw,
    deferredSqlEditorAssets,
    deferredSqlEditorBrotli,
    deferredSqlEditorGzip,
    deferredSqlEditorRaw,
    deferredSqlHighlighterAssets,
    deferredSqlHighlighterBrotli,
    deferredSqlHighlighterGzip,
    deferredSqlHighlighterRaw,
    deferredVisualizationAssets,
    deferredVisualizationBrotli,
    deferredVisualizationGzip,
    deferredVisualizationRaw,
    initialAssets,
    initialBrotli,
    initialGzip,
    initialRaw,
    initialRequestCount: initialAssets.length,
    initialScriptBrotli,
    initialScriptGzip,
    initialScriptRaw,
    maxAsyncScript,
    totalBrotli,
    totalGzip,
    totalRaw,
  };
}

function check({
  failures,
  label,
  actual,
  budget,
}: {
  failures: string[];
  label: string;
  actual: number;
  budget: number;
}) {
  if (actual > budget) {
    failures.push(`${label}: ${formatKiB(actual)} > ${formatKiB(budget)}`);
  }
}

function runBundleBudgetCheck(stats: BundleBudgetStats) {
  const failures = [
    ...stats.chartContractViolations,
    ...stats.productionContractViolations,
  ];

  check({
    failures,
    label: "deferred agent tools gzip",
    actual: stats.deferredAgentToolsGzip,
    budget: budgets.maxDeferredAgentToolsGzipBytes,
  });
  check({
    failures,
    label: "initial gzip",
    actual: stats.initialGzip,
    budget: budgets.maxInitialGzipBytes,
  });
  check({
    failures,
    label: "initial script gzip",
    actual: stats.initialScriptGzip,
    budget: budgets.maxInitialScriptGzipBytes,
  });
  check({
    failures,
    label: "core total gzip",
    actual: stats.coreTotalGzip,
    budget: budgets.maxTotalGzipBytes,
  });
  check({
    failures,
    label: "deferred visualization gzip",
    actual: stats.deferredVisualizationGzip,
    budget: budgets.maxDeferredVisualizationGzipBytes,
  });
  check({
    failures,
    label: "deferred SQL highlighter gzip",
    actual: stats.deferredSqlHighlighterGzip,
    budget: budgets.maxDeferredSqlHighlighterGzipBytes,
  });
  check({
    failures,
    label: "deferred charts gzip",
    actual: stats.deferredChartsGzip,
    budget: budgets.maxDeferredChartsGzipBytes,
  });
  check({
    failures,
    label: "deferred SQL editor gzip",
    actual: stats.deferredSqlEditorGzip,
    budget: budgets.maxDeferredSqlEditorGzipBytes,
  });
  if (stats.maxAsyncScript) {
    check({
      failures,
      label: `largest async script (${stats.maxAsyncScript.path})`,
      actual: stats.maxAsyncScript.gzip,
      budget: budgets.maxAsyncScriptGzipBytes,
    });
  }

  console.log(
    [
      `Bundle budget: initial=${formatKiB(stats.initialGzip)}`,
      `initial-br=${formatKiB(stats.initialBrotli)}`,
      `initial-raw=${formatKiB(stats.initialRaw)}`,
      `initial-requests=${stats.initialRequestCount}`,
      `initial-js=${formatKiB(stats.initialScriptGzip)}`,
      `initial-js-br=${formatKiB(stats.initialScriptBrotli)}`,
      `initial-js-raw=${formatKiB(stats.initialScriptRaw)}`,
      `core-total=${formatKiB(stats.coreTotalGzip)}`,
      `core-total-br=${formatKiB(stats.coreTotalBrotli)}`,
      `total=${formatKiB(stats.totalGzip)}`,
      `total-br=${formatKiB(stats.totalBrotli)}`,
      `total-raw=${formatKiB(stats.totalRaw)}`,
      `deferred-agent-tools=${formatKiB(stats.deferredAgentToolsGzip)}`,
      `deferred-visualization=${formatKiB(stats.deferredVisualizationGzip)}`,
      `deferred-visualization-br=${formatKiB(stats.deferredVisualizationBrotli)}`,
      `deferred-sql-highlighter=${formatKiB(stats.deferredSqlHighlighterGzip)}`,
      `deferred-sql-highlighter-br=${formatKiB(stats.deferredSqlHighlighterBrotli)}`,
      `deferred-charts=${formatKiB(stats.deferredChartsGzip)}`,
      `deferred-charts-br=${formatKiB(stats.deferredChartsBrotli)}`,
      `deferred-sql-editor=${formatKiB(stats.deferredSqlEditorGzip)}`,
      `deferred-sql-editor-br=${formatKiB(stats.deferredSqlEditorBrotli)}`,
      stats.maxAsyncScript
        ? `largest-async=${stats.maxAsyncScript.path} ${formatKiB(stats.maxAsyncScript.gzip)} gzip ${formatKiB(stats.maxAsyncScript.brotli)} br`
        : "largest-async=n/a",
    ].join(" ")
  );

  if (failures.length > 0) {
    throw new Error(`Bundle budget exceeded\n${failures.join("\n")}`);
  }
}

function isMainModule() {
  const [, entryPath] = process.argv;
  return isNonEmptyString(entryPath)
    ? resolve(entryPath) === import.meta.filename
    : false;
}

if (isMainModule()) {
  runBundleBudgetCheck(await collectBundleBudgetStats());
}

export { collectBundleBudgetStats, runBundleBudgetCheck };
