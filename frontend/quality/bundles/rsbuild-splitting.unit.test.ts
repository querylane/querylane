import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { createRsbuild } from "@rsbuild/core";
import { afterEach, expect, test } from "@rstest/core";
import { z } from "zod";
import { managedSplitChunksConfig } from "../../rsbuild.performance";

const splitPageContent = "shared-page-content-".repeat(1000);
const sourceMapSchema = z.object({ sources: z.array(z.string()) });
const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

test("shares a lazy page with its small route wrapper without duplicating it", async () => {
  const cwd = mkdtempSync(nodePath.join(tmpdir(), "querylane-split-"));

  temporaryDirectories.push(cwd);

  writeFileSync(
    nodePath.join(cwd, "entry.js"),
    'globalThis.loadPage = () => import("./page.js"); globalThis.loadRoute = () => import("./route.js");'
  );

  writeFileSync(
    nodePath.join(cwd, "route.js"),
    'import { renderPage } from "./page.js"; export const renderRoute = () => renderPage();'
  );

  writeFileSync(
    nodePath.join(cwd, "page.js"),
    `export const renderPage = () => ${JSON.stringify(splitPageContent)};`
  );

  const rsbuild = await createRsbuild({
    cwd,
    rsbuildConfig: {
      logLevel: "error",
      output: { minify: false, sourceMap: { js: "source-map" } },
      performance: { buildCache: false, printFileSize: false },
      source: { entry: { index: "./entry.js" } },
      splitChunks: managedSplitChunksConfig,
    },
  });

  const result = await rsbuild.build();

  try {
    const dist = nodePath.join(cwd, "dist");

    const pageChunks = readdirSync(dist, { encoding: "utf-8", recursive: true })
      .filter((file) => file.endsWith(".js.map"))
      .filter((file) => {
        const sourceMap = sourceMapSchema.parse(
          JSON.parse(readFileSync(nodePath.join(dist, file), "utf-8"))
        );

        return sourceMap.sources.some((source) => source.endsWith("/page.js"));
      });

    expect(pageChunks).toHaveLength(1);
    expect(pageChunks[0]?.replaceAll("\\", "/")).toContain("static/js/async/");
  } finally {
    await result.close();
  }
});
