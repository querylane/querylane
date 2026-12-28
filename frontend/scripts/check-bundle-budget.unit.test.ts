import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { afterEach, describe, expect, test } from "@rstest/core";
import {
  collectBundleBudgetStats,
  runBundleBudgetCheck,
} from "./check-bundle-budget";

const tempDirs: string[] = [];

function createDistDir() {
  const dir = mkdtempSync(join(tmpdir(), "querylane-budget-"));
  tempDirs.push(dir);
  return dir;
}

function writeAsset(
  root: string,
  relativePath: string,
  contents: string | Uint8Array
) {
  const absolutePath = join(root, relativePath);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, contents);
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { force: true, recursive: true });
  }
});

describe("collectBundleBudgetStats", () => {
  test("reuses asset measurements in HTML order without dropping repeated requests", async () => {
    const distDir = createDistDir();
    const indexHtmlPath = join(distDir, "index.html");
    writeFileSync(
      indexHtmlPath,
      '<script src="/main.js"></script><link rel="stylesheet" href="/app.css"><script src="./main.js"></script>'
    );
    writeAsset(distDir, "main.js", "boot();");
    writeAsset(distDir, "app.css", ".app { display: flex; }");

    const stats = await collectBundleBudgetStats({ distDir, indexHtmlPath });
    const main = stats.allAssets.find((asset) => asset.path === "main.js");
    expect(stats.initialAssets.map((asset) => asset.path)).toEqual([
      "main.js",
      "app.css",
      "main.js",
    ]);
    expect(stats.initialAssets[0]).toBe(main);
    expect(stats.initialAssets[2]).toBe(main);
    expect(stats.initialScriptGzip).toBe(2 * gzipSync("boot();").byteLength);
  });

  test("rejects a missing initial asset instead of undercounting it", async () => {
    const distDir = createDistDir();
    const indexHtmlPath = join(distDir, "index.html");
    writeFileSync(indexHtmlPath, '<script src="/missing.js"></script>');

    await expect(
      collectBundleBudgetStats({ distDir, indexHtmlPath })
    ).rejects.toThrow("missing.js");
  });

  test("rejects chart runtime in the initial download", async () => {
    const distDir = createDistDir();
    writeAsset(
      distDir,
      "index.html",
      '<script src="/static/js/index.js"></script>'
    );
    writeAsset(distDir, "static/js/index.js", "console.info('chart');");
    writeAsset(
      distDir,
      "static/js/index.js.map",
      JSON.stringify({
        sources: ["../../node_modules/@tanstack/charts/dist/scene.js"],
      })
    );

    const stats = await collectBundleBudgetStats({
      distDir,
      indexHtmlPath: join(distDir, "index.html"),
    });

    expect(stats.chartContractViolations).toEqual([
      "Chart runtime must stay deferred: static/js/index.js",
    ]);
  });

  test.each([
    "@tanstack/charts/dist/canvas.js",
    "@tanstack/charts/dist/motion.js",
    "@tanstack/charts/dist/spring.js",
    "d3-scale/src/index.js",
  ])("rejects unused chart capability %s", async (modulePath) => {
    const distDir = createDistDir();
    writeAsset(distDir, "index.html", "<main></main>");
    writeAsset(distDir, "static/js/async/chart.js", "console.info('chart');");
    writeAsset(
      distDir,
      "static/js/async/chart.js.map",
      JSON.stringify({
        sources: [`../../node_modules/${modulePath}`],
      })
    );

    const stats = await collectBundleBudgetStats({
      distDir,
      indexHtmlPath: join(distDir, "index.html"),
    });

    expect(stats.chartContractViolations).toEqual([
      `Unused chart capability in static/js/async/chart.js: ../../node_modules/${modulePath}`,
    ]);
  });

  test("allows SVG marks, compact scales and unrelated visualization D3", async () => {
    const distDir = createDistDir();
    writeAsset(
      distDir,
      "index.html",
      '<script src="/static/js/index.js"></script>'
    );
    writeAsset(distDir, "static/js/index.js", "console.info('lazy boundary');");
    writeAsset(
      distDir,
      "static/js/index.js.map",
      JSON.stringify({
        sources: ["../../src/components/charts/metric-chart.tsx"],
      })
    );
    writeAsset(distDir, "static/js/async/chart.js", "console.info('chart');");
    writeAsset(
      distDir,
      "static/js/async/chart.js.map",
      JSON.stringify({
        sources: [
          "../../node_modules/@tanstack/charts/dist/area.js",
          "../../node_modules/@tanstack/charts/dist/line.js",
          "../../node_modules/@tanstack/charts/dist/scales/linear.js",
          "../../node_modules/@tanstack/charts/dist/tooltip.js",
        ],
      })
    );
    writeAsset(distDir, "static/js/async/flow.js", "console.info('flow');");
    writeAsset(
      distDir,
      "static/js/async/flow.js.map",
      JSON.stringify({
        sources: [
          "../../node_modules/@xyflow/react/dist/esm/index.js",
          "../../node_modules/d3-zoom/src/index.js",
        ],
      })
    );

    const stats = await collectBundleBudgetStats({
      distDir,
      indexHtmlPath: join(distDir, "index.html"),
    });

    expect(stats.chartContractViolations).toEqual([]);
    expect(stats.deferredChartsAssets.map((asset) => asset.path)).toEqual([
      "static/js/async/chart.js",
    ]);
  });

  test("keeps deferred visualization chunks out of the core total budget", async () => {
    const distDir = createDistDir();
    writeAsset(
      distDir,
      "index.html",
      '<script src="/static/js/index.js"></script>'
    );
    writeAsset(distDir, "static/js/index.js", "console.log('core');");
    writeAsset(
      distDir,
      "static/js/async/flow.js",
      "console.log('react flow');"
    );
    writeAsset(
      distDir,
      "static/js/async/flow.js.map",
      JSON.stringify({
        sources: ["../../../../node_modules/@xyflow/react/dist/esm/index.js"],
      })
    );
    writeAsset(
      distDir,
      "static/js/async/database-map.js",
      "console.log('database map');"
    );
    writeAsset(
      distDir,
      "static/js/async/database-map.js.map",
      JSON.stringify({
        sources: [
          "../../../../src/features/database-visualization/flow-canvas.tsx",
        ],
      })
    );
    writeAsset(
      distDir,
      "static/js/async/data-explorer.js",
      "console.log('data explorer');"
    );

    const stats = await collectBundleBudgetStats({
      distDir,
      indexHtmlPath: join(distDir, "index.html"),
    });

    expect(
      stats.deferredVisualizationAssets.map((asset) => asset.path).toSorted()
    ).toEqual(["static/js/async/database-map.js", "static/js/async/flow.js"]);
    expect(stats.coreAssets.map((asset) => asset.path).toSorted()).toEqual([
      "index.html",
      "static/js/async/data-explorer.js",
      "static/js/index.js",
    ]);
    expect(stats.coreTotalGzip).toBeLessThan(stats.totalGzip);
  });

  test("keeps deferred SQL highlighter chunks out of the core total budget", async () => {
    const distDir = createDistDir();
    writeAsset(
      distDir,
      "index.html",
      '<script src="/static/js/index.js"></script>'
    );
    writeAsset(distDir, "static/js/index.js", "console.log('core');");
    writeAsset(
      distDir,
      "static/js/async/sql-highlighter.js",
      "console.log('shiki');"
    );
    writeAsset(
      distDir,
      "static/js/async/sql-highlighter.js.map",
      JSON.stringify({
        sources: ["../../../../node_modules/@shikijs/langs/dist/sql.mjs"],
      })
    );
    writeAsset(
      distDir,
      "static/js/async/data-explorer.js",
      "console.log('data explorer');"
    );

    const stats = await collectBundleBudgetStats({
      distDir,
      indexHtmlPath: join(distDir, "index.html"),
    });

    expect(
      stats.deferredSqlHighlighterAssets.map((asset) => asset.path)
    ).toEqual(["static/js/async/sql-highlighter.js"]);
    expect(stats.coreAssets.map((asset) => asset.path).toSorted()).toEqual([
      "index.html",
      "static/js/async/data-explorer.js",
      "static/js/index.js",
    ]);
    expect(stats.coreTotalGzip).toBeLessThan(stats.totalGzip);
  });

  test("reports raw, gzip, brotli, and initial request counts", async () => {
    const distDir = createDistDir();
    const indexHtmlPath = join(distDir, "index.html");
    const indexHtml =
      '<script type="module" src="/static/js/index.js"></script><link rel="stylesheet" href="/static/css/index.css">';
    const initialScript = "console.info('boot');".repeat(20);
    const initialStyle = ".app{color:var(--foreground);}".repeat(20);
    const asyncScript = "console.info('async');".repeat(10);

    writeFileSync(indexHtmlPath, indexHtml);
    writeAsset(distDir, "static/js/index.js", initialScript);
    writeAsset(distDir, "static/css/index.css", initialStyle);
    writeAsset(distDir, "static/js/async/feature.js", asyncScript);

    const stats = await collectBundleBudgetStats({ distDir, indexHtmlPath });

    expect(stats).toMatchObject({
      initialRaw:
        Buffer.byteLength(initialScript) + Buffer.byteLength(initialStyle),
      initialRequestCount: 2,
      initialScriptRaw: Buffer.byteLength(initialScript),
      totalRaw:
        Buffer.byteLength(initialScript) +
        Buffer.byteLength(initialStyle) +
        Buffer.byteLength(asyncScript) +
        Buffer.byteLength(indexHtml),
    });
    expect(stats).toMatchObject({
      initialScriptBrotli: brotliCompressSync(initialScript).byteLength,
      initialScriptGzip: gzipSync(initialScript).byteLength,
    });
  });
});

test.each(["react-scan", "bippy"])(
  "rejects production profiler %s in a hashed bundle map",
  async (name) => {
    const distDir = createDistDir();
    writeAsset(distDir, "index.html", "<main></main>");
    writeAsset(distDir, "static/js/async/hashed.js", "instrumentation();");
    writeAsset(
      distDir,
      "static/js/async/hashed.js.map",
      JSON.stringify({ sources: [`../../node_modules/${name}/dist/index.js`] })
    );
    const stats = await collectBundleBudgetStats({
      distDir,
      indexHtmlPath: join(distDir, "index.html"),
    });
    expect(stats.productionContractViolations).toEqual([
      `Development profiler in static/js/async/hashed.js: ../../node_modules/${name}/dist/index.js`,
    ]);
  }
);

test("rejects an emitted profiler and external profiler script", async () => {
  const distDir = createDistDir();
  writeAsset(
    distDir,
    "index.html",
    '<script src="https://unpkg.com/react-scan@0.5.7/dist/auto.global.js"></script>'
  );
  writeAsset(distDir, "react-scan.js", "instrumentation();");
  const stats = await collectBundleBudgetStats({
    distDir,
    indexHtmlPath: join(distDir, "index.html"),
  });
  expect(stats.productionContractViolations).toContain(
    "Development profiler asset: react-scan.js"
  );
  expect(stats.productionContractViolations).toContain(
    "Development profiler script in index.html: https://unpkg.com/react-scan@0.5.7/dist/auto.global.js"
  );
});

test("allows production assets without profiling sources", async () => {
  const distDir = createDistDir();
  writeAsset(
    distDir,
    "index.html",
    '<script src="/static/js/index.js"></script>'
  );
  writeAsset(distDir, "static/js/index.js", "application();");
  writeAsset(
    distDir,
    "static/js/index.js.map",
    JSON.stringify({ sources: ["../../src/main.tsx"] })
  );
  const stats = await collectBundleBudgetStats({
    distDir,
    indexHtmlPath: join(distDir, "index.html"),
  });
  expect(stats.productionContractViolations).toEqual([]);
});

describe("deferred agent bundle contract", () => {
  const agentSource = "../../src/features/agent-drafts/agent-draft-session.ts";
  const agentPath = "static/js/async/agent-tools.test.js";
  function agentAsset(
    sources: string[],
    text = "console.info('deferred agent');"
  ) {
    const dir = createDistDir();
    writeAsset(
      dir,
      "index.html",
      '<script src="/static/js/index.js"></script>'
    );
    writeAsset(dir, "static/js/index.js", "console.info('ordinary UI');");
    writeAsset(dir, agentPath, text);
    writeAsset(dir, `${agentPath}.map`, JSON.stringify({ sources }));
    return { distDir: dir, indexHtmlPath: join(dir, "index.html") };
  }
  test("separately measures a pure agent-tools chunk without changing core caps", async () => {
    const input = agentAsset([agentSource]);
    const stats = await collectBundleBudgetStats(input);
    expect(stats.deferredAgentToolsGzip).toBe(
      gzipSync("console.info('deferred agent');").byteLength
    );
    expect(stats.coreTotalGzip).toBe(
      stats.totalGzip - stats.deferredAgentToolsGzip
    );
    expect(stats.productionContractViolations).toEqual([]);
  });
  test("charges the bridge and configuration-only review to the same budget", async () => {
    const input = agentAsset([
      "../../node_modules/@ui-sdk/core/dist/page/agent/agent.js",
    ]);
    const reviewPath = "static/js/async/agent-tools.review.test.js";
    writeAsset(input.distDir, reviewPath, "console.info('review');");
    writeAsset(
      input.distDir,
      `${reviewPath}.map`,
      JSON.stringify({
        sources: [
          agentSource,
          "../../node_modules/@ui-sdk/core/dist/page/history/history.js",
        ],
      })
    );
    const stats = await collectBundleBudgetStats(input);
    expect(stats.deferredAgentToolsGzip).toBe(
      gzipSync("console.info('deferred agent');").byteLength +
        gzipSync("console.info('review');").byteLength
    );
  });
  test.each([
    "../../src/components/console-pages/instance-page.tsx",
    "../../src/features/agent-drafts/instance-draft.ts",
    "../../src/features/agent-drafts/ui-observation.ts",
    "../../node_modules/@ui-sdk/core/dist/components/button/button.js",
  ])("keeps mixed or eager modules in core: %s", async (source) => {
    const stats = await collectBundleBudgetStats(
      agentAsset([agentSource, source])
    );
    expect(stats.deferredAgentToolsGzip).toBe(0);
    expect(stats.coreTotalGzip).toBe(stats.totalGzip);
  });
  test("rejects native tools accidentally imported into the initial download", async () => {
    const input = agentAsset([agentSource]);
    writeAsset(
      input.distDir,
      "static/js/index.js.map",
      JSON.stringify({
        sources: ["../../node_modules/@ui-sdk/core/dist/page/agent/agent.js"],
      })
    );
    const stats = await collectBundleBudgetStats(input);
    expect(stats.productionContractViolations).toEqual([
      "Agent tools must stay out of the initial download: static/js/index.js",
    ]);
  });
  test("the real checker rejects an oversized optional agent chunk", async () => {
    const oversized = Array.from({ length: 3000 }, (_, index) =>
      createHash("sha256").update(String(index)).digest("hex")
    ).join("");
    const input = agentAsset([agentSource], oversized);
    const stats = await collectBundleBudgetStats(input);
    expect(() => {
      runBundleBudgetCheck(stats);
    }).toThrow("deferred agent tools gzip");
  });
});

function payloadForGzipBytes(targetBytes: number) {
  // Deterministic raw bytes avoid the cost of Brotli-compressing hex text.
  const source = createHash("shake256", { outputLength: targetBytes })
    .update("core-budget")
    .digest();
  let start = 0;
  let end = source.length;
  // Match the compressed size on this platform, not a fixed input length.
  while (start < end) {
    const middle = Math.floor((start + end) / 2);
    const size = gzipSync(source.subarray(0, middle)).byteLength;
    if (size < targetBytes) {
      start = middle + 1;
    } else {
      end = middle;
    }
  }
  return source.subarray(0, start);
}

function coreBudgetFixture(targetKiB: number) {
  const distDir = createDistDir();
  writeAsset(distDir, "index.html", "<main></main>");
  const payload = payloadForGzipBytes(Math.floor((targetKiB * 1024) / 16));
  // Many sub-limit chunks exercise total core size, not the async-file cap.
  for (let index = 0; index < 16; index += 1) {
    writeAsset(distDir, `static/js/async/core-${index}.js`, payload);
  }
  return { distDir, indexHtmlPath: join(distDir, "index.html") };
}

test("accepts the approved Base UI plus SDK core allowance", async () => {
  const input = coreBudgetFixture(1080);
  const stats = await collectBundleBudgetStats(input);
  expect(stats.coreTotalGzip).toBeGreaterThanOrEqual(1080 * 1024);
  expect(stats.coreTotalGzip).toBeLessThan(1081 * 1024);
  expect(() => {
    runBundleBudgetCheck(stats);
  }).not.toThrow();
});

test("rejects growth beyond the approved Base UI plus SDK core allowance", async () => {
  const input = coreBudgetFixture(1105);
  const stats = await collectBundleBudgetStats(input);
  expect(stats.coreTotalGzip).toBeGreaterThanOrEqual(1105 * 1024);
  expect(stats.coreTotalGzip).toBeLessThan(1106 * 1024);
  expect(() => {
    runBundleBudgetCheck(stats);
  }).toThrow("core total gzip");
});
