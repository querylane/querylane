import { lstatSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { parseArgs } from "node:util";
import {
  type MemoryBuild,
  memoryBuildSchema,
  memorySha256,
} from "./memory-build";

const MANIFEST_HELP = `Generate a verified production build manifest for retained-resource diagnostics.
Revision and build ID are explicit producer attestations; no build is started.
Usage: bun run memory:manifest -- --dist-dir DIR --revision SHA --build-id ID --output FILE
Example:
  bun run memory:manifest -- --dist-dir /tmp/immutable-dist --revision "$(git rev-parse HEAD)" --build-id local-1 --output /tmp/memory-build.json
Exit: 0 manifest written; 1 invalid dist or write failure; 2 invalid arguments.`;

function isAssetPath(relativePath: string): boolean {
  return (
    relativePath === "/theme-init.js" ||
    (relativePath.startsWith("/static/") &&
      (relativePath.endsWith(".js") || relativePath.endsWith(".css")))
  );
}

function collectAssets(
  directory: string,
  prefix: string,
  assets: Record<string, string>
): void {
  const entries = readdirSync(directory).toSorted();
  for (const entry of entries) {
    const fullPath = join(directory, entry);
    const stat = lstatSync(fullPath);
    if (stat.isSymbolicLink()) {
      throw new Error(`Symlink is not allowed in immutable build: ${fullPath}`);
    }
    const relativePath = `${prefix}/${entry}`;
    if (stat.isDirectory()) {
      collectAssets(fullPath, relativePath, assets);
    } else if (stat.isFile() && isAssetPath(relativePath)) {
      assets[relativePath] = memorySha256(readFileSync(fullPath));
    }
  }
}

function buildMemoryManifest(input: {
  buildId: string;
  distDir: string;
  revision: string;
}): MemoryBuild {
  const root = resolve(input.distDir);
  const rootStat = lstatSync(root);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error(`--dist-dir must be a real directory: ${root}`);
  }
  const entryPath = join(root, "index.html");
  const entryStat = lstatSync(entryPath);
  if (entryStat.isSymbolicLink() || !entryStat.isFile()) {
    throw new Error(`Missing production entry file: ${entryPath}`);
  }
  const assets: Record<string, string> = {};
  collectAssets(root, "", assets);
  return memoryBuildSchema.parse({
    mode: "production",
    revision: input.revision,
    buildId: input.buildId,
    entrySha256: memorySha256(readFileSync(entryPath)),
    assets,
  });
}

function parseManifestArguments(args: readonly string[]) {
  const { values } = parseArgs({
    args: [...args],
    strict: true,
    allowPositionals: false,
    options: {
      help: { type: "boolean" },
      "dist-dir": { type: "string" },
      revision: { type: "string" },
      "build-id": { type: "string" },
      output: { type: "string" },
    },
  });
  if (values.help === true) {
    return { help: true } as const;
  }
  if (
    values["dist-dir"] === undefined ||
    values.revision === undefined ||
    values["build-id"] === undefined ||
    values.output === undefined
  ) {
    throw new Error(
      "Required: --dist-dir, --revision, --build-id and --output. Run --help for an example."
    );
  }
  return {
    help: false,
    distDir: values["dist-dir"],
    revision: values.revision,
    buildId: values["build-id"],
    output: values.output,
  } as const;
}

function main(): number {
  let args: ReturnType<typeof parseManifestArguments>;
  try {
    args = parseManifestArguments(process.argv.slice(2));
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  if (args.help) {
    console.log(MANIFEST_HELP);
    return 0;
  }
  try {
    const manifest = buildMemoryManifest({
      distDir: args.distDir,
      revision: args.revision,
      buildId: args.buildId,
    });
    const outputPath = resolve(args.output);
    writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, {
      mode: 0o600,
      flag: "wx",
    });
    console.log(
      JSON.stringify({
        assetCount: Object.keys(manifest.assets).length,
        buildId: manifest.buildId,
        output: outputPath,
        revision: manifest.revision,
      })
    );
    return 0;
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

if (import.meta.main) {
  process.exitCode = main();
}

export { buildMemoryManifest };
