import { readdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import nodePath from "node:path";
import { promisify } from "node:util";
import { brotliCompress, gzipSync } from "node:zlib";
import { isNonEmptyString } from "../../src/lib/value-guards";

const BUILD_ASSET_EXTENSION_PATTERN = /\.(?:html|css|js)$/u;

const LEADING_SLASH_PATTERN = /^\//u;

interface BundleBudgetAsset {
  brotli: number;
  gzip: number;
  path: string;
  raw: number;
}

const MAX_BROTLI_JOBS = 8;
const compressBrotli = promisify(brotliCompress);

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

const measureBuildAssets = async (distDir: string) => {
  const paths = allBuildAssets(distDir);
  const entries = paths.entries();
  const assets: BundleBudgetAsset[] = [];

  const measureNext = async (): Promise<void> => {
    const entry = entries.next();

    if (entry.done === true) {
      return;
    }

    const [index, path] = entry.value;
    const contents = readFileSync(nodePath.join(distDir, path));

    const brotli = await compressBrotli(contents);

    assets[index] = {
      path,
      brotli: brotli.byteLength,
      gzip: gzipSync(contents).byteLength,
      raw: contents.byteLength,
    };

    await measureNext();
  };

  const concurrency = Math.min(
    availableParallelism(),
    MAX_BROTLI_JOBS,
    paths.length
  );

  await Promise.all(Array.from({ length: concurrency }, measureNext));

  return assets;
};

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

    files.push(
      nodePath.posix.normalize(assetPath.replace(LEADING_SLASH_PATTERN, ""))
    );
  }

  return files;
};

export type { BundleBudgetAsset };

export { initialAssetPaths, measureBuildAssets };
