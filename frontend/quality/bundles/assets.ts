import { readdirSync, readFileSync } from "node:fs";
import nodePath from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { isNonEmptyString } from "../../src/lib/value-guards";

const BUILD_ASSET_EXTENSION_PATTERN = /\.(?:html|css|js)$/u;

const LEADING_SLASH_PATTERN = /^\//u;

interface BundleBudgetAsset {
  brotli: number;
  gzip: number;
  path: string;
  raw: number;
}

const assetSizes = (distDir: string, relativePath: string) => {
  const contents = readFileSync(nodePath.join(distDir, relativePath));

  return {
    brotli: brotliCompressSync(contents).byteLength,
    gzip: gzipSync(contents).byteLength,
    raw: contents.byteLength,
  };
};

const allBuildAssets: (directory: string, prefix?: string) => string[] = (
  directory,
  prefix = ""
) =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    const absolutePath = nodePath.join(directory, entry.name);

    if (entry.isDirectory()) {
      return allBuildAssets(absolutePath, relativePath);
    }

    return BUILD_ASSET_EXTENSION_PATTERN.test(entry.name) ? [relativePath] : [];
  });

const initialAssetPaths = (indexHtml: string) => {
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

    files.push(assetPath.replace(LEADING_SLASH_PATTERN, ""));
  }

  return files;
};

export type { BundleBudgetAsset };

export { allBuildAssets, assetSizes, initialAssetPaths };
