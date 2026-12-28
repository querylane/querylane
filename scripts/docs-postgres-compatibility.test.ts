import { expect, test } from "bun:test";
import { access, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

type CompatibilityMatrixEntry = {
	image: string;
	label: string;
	meta?: string;
	packages: string;
};

type BackendTestWorkflow = {
	jobs?: {
		"postgres-compatibility"?: {
			strategy?: {
				matrix?: {
					include?: CompatibilityMatrixEntry[];
				};
			};
		};
	};
};

const root = join(import.meta.dir, "..");
const read = (relativePath: string) =>
	readFile(join(root, relativePath), "utf8");

const imageTag = (image: string) => image.split("@")[0] ?? image;

const majorVersionFromImage = (image: string) => {
	const match = imageTag(image).match(/^postgres:(\d+)(?:\.\d+)?-/u);
	if (!match?.[1]) {
		throw new Error(`Could not extract PostgreSQL major version from ${image}`);
	}
	return match[1];
};

const parseMarkdownTableRows = (
	markdown: string,
	headerPrefix: string,
): string[][] => {
	const lines = markdown.replace(/\r\n?/gu, "\n").split("\n");
	const headerIndex = lines.findIndex((line) => line.startsWith(headerPrefix));
	if (headerIndex < 0) {
		throw new Error(`Could not find table starting with "${headerPrefix}"`);
	}
	const rows: string[][] = [];
	for (let index = headerIndex + 2; index < lines.length; index += 1) {
		const line = lines[index]?.trim() ?? "";
		if (!line.startsWith("|")) {
			break;
		}
		rows.push(
			line
				.slice(1, -1)
				.split("|")
				.map((cell) => cell.trim()),
		);
	}
	return rows;
};

test("keeps documented PostgreSQL compatibility matrix rows aligned with CI workflow", async () => {
	const [workflowRaw, auditDoc, siteDoc, testutilGo] = await Promise.all([
		read(".github/workflows/backend-test.yml"),
		read("docs/audits/postgresql-19-readiness.md"),
		read("docs/site/postgresql-compatibility.mdx"),
		read("backend/integration/testutil/postgres.go"),
	]);

	const workflow = Bun.YAML.parse(workflowRaw) as BackendTestWorkflow;
	const entries =
		workflow.jobs?.["postgres-compatibility"]?.strategy?.matrix?.include ?? [];

	expect(entries.length).toBeGreaterThanOrEqual(4);

	const defaultImageMatch = testutilGo.match(
		/defaultPostgresImage\s*=\s*"([^"]+)"/u,
	);
	expect(defaultImageMatch?.[1]).toBeTruthy();
	const defaultImage = defaultImageMatch?.[1] ?? "";
	expect(auditDoc).toContain(defaultImage);
	expect(siteDoc).toContain(defaultImage);

	// Audit table: assert exact row-by-row parity (label, instance image, meta image, packages)
	const auditRows = parseMarkdownTableRows(auditDoc, "| Matrix label |");
	expect(auditRows.length).toBe(entries.length);
	const auditByLabel = new Map(
		auditRows.map((row) => [row[0]?.replace(/^`|`$/gu, "") ?? "", row]),
	);

	// Site table: assert row-level instance/meta pairing
	const siteRows = parseMarkdownTableRows(siteDoc, "| Combination |");
	expect(siteRows.length).toBe(entries.length + 1); // +1 for default baseline row
	expect(siteRows[0]?.[1]).toContain(`\`${defaultImage}\``);

	const testedMajors = new Set<string>();
	for (const entry of entries) {
		const auditRow = auditByLabel.get(entry.label);
		expect(auditRow, `missing audit row for ${entry.label}`).toBeDefined();
		expect(auditRow?.[1]).toBe(`\`${entry.image}\``);
		expect(auditRow?.[3]).toBe(`\`${entry.packages}\``);

		const instanceTag = imageTag(entry.image);
		const instanceMajor = majorVersionFromImage(entry.image);
		testedMajors.add(instanceMajor);

		const runsRpc = entry.packages.includes("./integration/rpctest");
		const runsEngine = entry.packages.includes("./engine/postgres");
		const assertRowScope = (scope: string | undefined) => {
			if (runsRpc) {
				expect(scope).toContain("RPC");
			} else {
				expect(scope).not.toContain("RPC");
			}
			if (runsEngine) {
				expect(scope).toContain("Engine");
			} else {
				expect(scope).not.toContain("Engine");
			}
		};

		if (entry.meta) {
			expect(auditRow?.[2]).toBe(`\`${entry.meta}\``);
			const metaTag = imageTag(entry.meta);
			const metaMajor = majorVersionFromImage(entry.meta);
			testedMajors.add(metaMajor);

			const labelPattern = new RegExp(
				`^PostgreSQL ${instanceMajor}(?:\\.\\d+)? instance \\+ ${metaMajor}(?:\\.\\d+)? meta database$`,
				"u",
			);
			const matchingSiteRow = siteRows.find(
				(row) =>
					labelPattern.test(row[0] ?? "") &&
					(row[1] ?? "").includes(
						`\`${instanceTag}\` instance + \`${metaTag}\` meta`,
					),
			);
			expect(
				matchingSiteRow,
				`missing site mixed-major row pairing label+images for ${instanceTag} instance + ${metaTag} meta`,
			).toBeDefined();
			assertRowScope(matchingSiteRow?.[2]);
		} else if (runsRpc) {
			expect(auditRow?.[2]).toBe("Same container");
			const labelPattern = new RegExp(
				`^PostgreSQL ${instanceMajor}(?:\\.\\d+)? instance \\+ ${instanceMajor}(?:\\.\\d+)? meta database$`,
				"u",
			);
			const matchingSiteRow = siteRows.find(
				(row) =>
					labelPattern.test(row[0] ?? "") &&
					!(row[1] ?? "").includes(" + ") &&
					(row[1] ?? "").includes(`\`${instanceTag}\``),
			);
			expect(
				matchingSiteRow,
				`missing site shared-container row for PostgreSQL ${instanceMajor} (${instanceTag})`,
			).toBeDefined();
			assertRowScope(matchingSiteRow?.[2]);
		} else {
			expect(auditRow?.[2]).toContain("N/A");
			const labelPattern = new RegExp(
				`^PostgreSQL ${instanceMajor}(?:\\.\\d+)? instance$`,
				"u",
			);
			const matchingSiteRow = siteRows.find(
				(row) =>
					labelPattern.test(row[0] ?? "") &&
					!(row[1] ?? "").includes(" + ") &&
					(row[1] ?? "").includes(`\`${instanceTag}\``),
			);
			expect(
				matchingSiteRow,
				`missing site engine-only row for PostgreSQL ${instanceMajor} (${instanceTag})`,
			).toBeDefined();
			assertRowScope(matchingSiteRow?.[2]);
		}
	}

	for (const major of testedMajors) {
		expect(siteDoc).toContain(`PostgreSQL ${major}`);
	}
});

test("documents the workbench allowlist and deferred maintenance commands", async () => {
	// TestValidateReadOnlyStatementRejectsNonReadQueries exercises the actual
	// preflight. Keep the operator and audit tables consistent without parsing Go.
	const [auditDoc, siteDoc] = await Promise.all([
		read("docs/audits/postgresql-19-readiness.md"),
		read("docs/site/postgresql-compatibility.mdx"),
	]);

	const auditRow = auditDoc.split("\n").find((row) =>
		row.startsWith("| **Read-only workbench SQL guardrails**"),
	);
	const siteRow = siteDoc.split("\n").find((row) =>
		row.startsWith("| **`REPACK`"),
	);
	for (const row of [auditRow, siteRow]) {
		expect(row).toContain("only statements starting with");
		for (const keyword of ["SELECT", "WITH", "VALUES", "TABLE", "SHOW"]) {
			expect(row).toContain(`\`${keyword}\``);
		}
		for (const keyword of ["REPACK", "CLUSTER", "VACUUM", "ANALYZE"]) {
			expect(row).toContain(`\`${keyword}\``);
		}
	}
});

test("directs bounded standby waits to a separate client, not the workbench", async () => {
	for (const path of [
		"docs/site/postgresql-compatibility.mdx",
		"docs/site/use-querylane.mdx",
		"docs/audits/postgresql-19-readiness.md",
	]) {
		const guidance = (await read(path)).split("\n").find((line) =>
			line.includes("WAIT FOR LSN"),
		);
		expect(guidance, path).toContain("workbench rejects");
		expect(guidance, path).toContain("separate PostgreSQL client");
	}
});

test("keeps every relative repository link in the PostgreSQL compatibility audit valid", async () => {
	const auditPath = join(root, "docs/audits/postgresql-19-readiness.md");
	const auditDoc = await readFile(auditPath, "utf8");
	const auditDir = dirname(auditPath);

	const relativeLinks = [
		...auditDoc.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]+)?\)/gu),
	]
		.map((match) => match[1])
		.filter(
			(target): target is string =>
				Boolean(target) &&
				!target.startsWith("http://") &&
				!target.startsWith("https://") &&
				!target.startsWith("mailto:"),
		);

	expect(relativeLinks.length).toBeGreaterThanOrEqual(20);

	for (const target of new Set(relativeLinks)) {
		const resolvedPath = resolve(auditDir, target);
		await expect(access(resolvedPath)).resolves.toBeNull();
	}
});
