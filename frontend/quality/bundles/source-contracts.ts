import { existsSync, readFileSync } from "node:fs";
import nodePath from "node:path";
import { z } from "zod";
import type { BundleBudgetAsset } from "./assets";

const UNUSED_CHART_CAPABILITY_PATTERN =
  /node_modules\/(?:@tanstack\/charts\/dist\/(?:canvas|motion|spring)[./-]|d3-scale\/)/u;

const DEVELOPMENT_PROFILER_PATTERN =
  /(?:^|[/@])(?:react-scan|bippy)(?:[./@-]|$)/u;

const sourceMapSources = (distDir: string, relativePath: string) => {
  if (!relativePath.endsWith(".js")) {
    return [];
  }

  const sourceMapPath = nodePath.join(distDir, `${relativePath}.map`);

  if (!existsSync(sourceMapPath)) {
    return [];
  }

  const sourceMap = z
    .looseObject({ sources: z.array(z.string()) })
    .parse(JSON.parse(readFileSync(sourceMapPath, "utf-8")));

  return sourceMap.sources;
};

const productionContractViolations = (
  distDir: string,
  indexHtml: string,
  assets: readonly BundleBudgetAsset[]
) => {
  const violations: string[] = [];

  for (const match of indexHtml.matchAll(
    /<script\b[^>]+src=["'](?<source>[^"']+)["']/gu
  )) {
    const { source } = match.groups ?? {};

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
};

const productionAssetViolations = (distDir: string, path: string) => {
  const violations = DEVELOPMENT_PROFILER_PATTERN.test(path)
    ? [`Development profiler asset: ${path}`]
    : [];

  for (const source of sourceMapSources(distDir, path)) {
    if (DEVELOPMENT_PROFILER_PATTERN.test(source.replaceAll("\\", "/"))) {
      violations.push(`Development profiler in ${path}: ${source}`);
    }
  }

  return violations;
};

export {
  productionContractViolations,
  sourceMapSources,
  UNUSED_CHART_CAPABILITY_PATTERN,
};
