import { isAgentToolsModulePath } from "./agent-bundle-contract";
import type { BundleBudgetAsset } from "./assets";
import { sourceMapSources } from "./source-contracts";

const isDeferredAgentToolsAsset = (distDir: string, relativePath: string) => {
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
};

const initialAgentViolations = (
  distDir: string,
  assets: BundleBudgetAsset[],
  initial: Set<string>
) =>
  assets.flatMap((asset) => {
    if (!initial.has(asset.path)) {
      return [];
    }

    return sourceMapSources(distDir, asset.path).some((source) =>
      isAgentToolsModulePath(source)
    )
      ? [`Agent tools must stay opt-in and deferred: ${asset.path}`]
      : [];
  });

const isDeferredVisualizationAsset = (distDir: string, relativePath: string) =>
  sourceMapSources(distDir, relativePath).some((source) => {
    const normalizedSource = source.replaceAll("\\", "/");

    return (
      normalizedSource.includes("node_modules/@xyflow/") ||
      normalizedSource.includes("src/features/database-visualization/")
    );
  });

const isDeferredChartsAsset = (distDir: string, relativePath: string) =>
  sourceMapSources(distDir, relativePath).some((source) => {
    const normalizedSource = source.replaceAll("\\", "/");

    return (
      normalizedSource.includes("node_modules/@tanstack/charts/") ||
      normalizedSource.includes("src/components/charts/metric-time-chart") ||
      normalizedSource.includes("src/components/charts/sparkline-chart")
    );
  });

const isDeferredSqlEditorAsset = (distDir: string, relativePath: string) =>
  sourceMapSources(distDir, relativePath).some((source) => {
    const normalizedSource = source.replaceAll("\\", "/");

    return (
      normalizedSource.includes("node_modules/@codemirror/") ||
      normalizedSource.includes("node_modules/@lezer/") ||
      normalizedSource.includes("node_modules/sql-formatter/") ||
      normalizedSource.includes("src/features/sql-workbench/")
    );
  });

const isDeferredSqlHighlighterAsset = (distDir: string, relativePath: string) =>
  sourceMapSources(distDir, relativePath).some((source) => {
    const normalizedSource = source.replaceAll("\\", "/");

    return (
      normalizedSource.includes("node_modules/@shikijs/") ||
      normalizedSource.includes("node_modules/shiki/")
    );
  });

export {
  initialAgentViolations,
  isDeferredAgentToolsAsset,
  isDeferredChartsAsset,
  isDeferredSqlEditorAsset,
  isDeferredSqlHighlighterAsset,
  isDeferredVisualizationAsset,
};
