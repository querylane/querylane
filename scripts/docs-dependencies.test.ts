import { expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import manifest from "../package.json";

const require = createRequire(new URL("../package.json", import.meta.url));

test("Vercel route conversion protects adjacent parameters and preserves captures", () => {
	const { convertRewrites } = require("@vercel/routing-utils");
	const [route] = convertRewrites([
		{ source: "/:a-:b", destination: "/target/:a/:b" },
	]);
	expect(route.dest).toBe("/target/$1/$2");
	expect(new RegExp(route.src).exec("/a-b-c")?.slice(1)).toEqual(["a-b", "c"]);
	const result = execFileSync(
		"node",
		[
			"-e",
			`
		const expression = new RegExp(${JSON.stringify(route.src)});
		if (expression.test('/a' + '-a'.repeat(100000) + '/a')) process.exit(1);
	`,
		],
		{ timeout: 3000 },
	);
	expect(result.length).toBe(0);
});

test("typography handles a flat selector without quadratic CPU exhaustion", () => {
	const utils = require.resolve("@tailwindcss/typography/src/utils.js");
	const result = execFileSync(
		"node",
		[
			"-e",
			`
		const assert = require('node:assert/strict');
		const { commonTrailingPseudos } = require(${JSON.stringify(utils)});
		const selector = '.a'.repeat(100000);
		assert.deepEqual(commonTrailingPseudos(selector + '::before'), ['::before', selector]);
		assert.deepEqual(commonTrailingPseudos('h1::before, h2::before'), ['::before', 'h1, h2']);
	`,
		],
		{ timeout: 3000 },
	);
	expect(result.length).toBe(0);
});

test("docs:audit rejects missing alt text and accepts the repair", async () => {
	const command = manifest.scripts["docs:audit"];
	expect(command).toBe("blume audit --strict");
	const workspace = await mkdtemp(join(tmpdir(), "querylane-blume-audit-"));
	const runAudit = (args: string[], expectedStatus: number) => {
		const result = spawnSync(
			join(import.meta.dir, "../node_modules/.bin/blume"),
			[...args, "--only=image_alt_missing"],
			{ cwd: workspace, encoding: "utf8", timeout: 15_000 },
		);
		if (result.error) throw result.error;
		const output = result.stdout + result.stderr;
		expect(result.status, output).toBe(expectedStatus);
		return output;
	};
	const writePage = (alt: string) =>
		writeFile(
			join(workspace, "dist/index.html"),
			`<!doctype html>
<html lang="en">
<head><title>Querylane audit</title></head>
<body><main>
  <h1>Database map</h1>
  <img src="/diagram.png" width="100" height="100" ${alt} />
</main></body>
</html>`,
		);

	try {
		await writeFile(
			join(workspace, "blume.config.ts"),
			'export default { title: "Audit Probe", description: "Probe docs" };\n',
		);
		await mkdir(join(workspace, "docs"));
		await writeFile(join(workspace, "docs/index.md"), "# Probe\n");
		await mkdir(join(workspace, "dist"));

		const args = command.split(" ").slice(1);
		await writePage("");
		expect(runAudit(["audit"], 0)).toContain("Missing alt text");
		expect(runAudit(args, 1)).toContain("Missing alt text");
		await writePage('alt="Two tables connected by a foreign key"');
		expect(runAudit(args, 0)).not.toContain("Missing alt text");
	} finally {
		await rm(workspace, { recursive: true, force: true });
	}
}, 60_000);
