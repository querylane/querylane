import { expect, test } from "bun:test";
import { access, readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const root = join(import.meta.dir, "..");
const decisionsRoot = join(root, "docs/decisions");
const boundedUiRecordPath = join(decisionsRoot, "bounded-ui-investigations.md");
const decisionsReadmePath = join(decisionsRoot, "README.md");
const frontendAgentsPath = join(root, "frontend/AGENTS.md");

const INVESTIGATION_IDS = [
	"Q08",
	"E01",
	"E02",
	"E03",
	"E04",
	"E05",
	"E06",
	"E07",
	"E08",
	"E09",
] as const;

const EXTERNAL_OR_MAILTO = /^(?:https?:|mailto:)/iu;

const stripFencedCodeBlocks = (markdown: string): string => {
	const lines = markdown.replace(/\r\n?/gu, "\n").split("\n");
	const kept: string[] = [];
	let fenceChar: "`" | "~" | null = null;
	let fenceLength = 0;

	for (const line of lines) {
		if (fenceChar !== null) {
			const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/u);
			const marker = closeMatch?.[1];
			if (
				marker &&
				marker.startsWith(fenceChar) &&
				marker.length >= fenceLength
			) {
				fenceChar = null;
				fenceLength = 0;
			}
			continue;
		}
		const backtickOpen = line.match(/^ {0,3}(`{3,})[^`]*$/u)?.[1];
		if (backtickOpen) {
			fenceChar = "`";
			fenceLength = backtickOpen.length;
			continue;
		}
		const tildeOpen = line.match(/^ {0,3}(~{3,})/u)?.[1];
		if (tildeOpen) {
			fenceChar = "~";
			fenceLength = tildeOpen.length;
			continue;
		}
		kept.push(line);
	}
	return kept.join("\n");
};

const extractRenderedLinks = (markdown: string): string[] => {
	const html = Bun.markdown
		.html(markdown)
		.replace(/<!--[\s\S]*?-->/gu, "")
		.replace(/<code\b[^>]*>[\s\S]*?<\/code>/giu, "");
	const links: string[] = [];
	for (const match of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/giu)) {
		const target = match[1];
		if (target) {
			links.push(target);
		}
	}
	return links;
};

// Matches GitHub's github-slugger heading algorithm: lowercase, keep letters,
// numbers, spaces, underscores, and hyphens, then map each space to `-` without
// collapsing runs (so ` — ` produces `--`).
const toGithubAnchor = (heading: string): string =>
	heading
		.toLowerCase()
		.replace(/[`*~]/gu, "")
		.replace(/[^\p{L}\p{N}\s_-]/gu, "")
		.trim()
		.replace(/\s/gu, "-");

const extractHeadingAnchors = (markdown: string): Set<string> => {
	const visible = stripFencedCodeBlocks(markdown).replace(
		/<!--[\s\S]*?-->/gu,
		"",
	);
	const anchors = new Set<string>();
	for (const match of visible.matchAll(/^#{1,6}\s+(.+)$/gmu)) {
		const heading = match[1];
		if (heading) {
			anchors.add(toGithubAnchor(heading));
		}
	}
	return anchors;
};

const pathExists = async (targetPath: string): Promise<boolean> => {
	try {
		await access(targetPath);
		return true;
	} catch {
		return false;
	}
};

const findNamedFiles = async (
	directory: string,
	targetName: string,
): Promise<string[]> => {
	const entries = await readdir(directory, { withFileTypes: true });
	const matches: string[] = [];
	for (const entry of entries) {
		const fullPath = join(directory, entry.name);
		if (entry.isDirectory()) {
			matches.push(...(await findNamedFiles(fullPath, targetName)));
		} else if (entry.name === targetName) {
			matches.push(fullPath);
		}
	}
	return matches;
};

test("matches GitHub heading slugger rules including em-dash double hyphens", () => {
	expect(
		toGithubAnchor("E05: Superseded — keep the `#425` split column contract"),
	).toBe("e05-superseded--keep-the-425-split-column-contract");
	expect(toGithubAnchor("Keep `query_metrics` snake_case")).toBe(
		"keep-query_metrics-snake_case",
	);
});

test("resolves every relative markdown link, same-file anchor, and cross-file markdown fragment in docs/decisions/*.md", async () => {
	const entries = (await readdir(decisionsRoot)).filter((name) =>
		name.endsWith(".md"),
	);
	expect(entries).toContain("README.md");
	expect(entries).toContain("bounded-ui-investigations.md");

	let checkedRelativeLinks = 0;
	let checkedInternalAnchors = 0;
	const targetAnchorCache = new Map<string, Set<string>>();

	for (const entry of entries) {
		const filePath = join(decisionsRoot, entry);
		const content = await readFile(filePath, "utf8");
		const anchors = extractHeadingAnchors(content);
		const links = extractRenderedLinks(content);

		for (const rawTarget of links) {
			if (EXTERNAL_OR_MAILTO.test(rawTarget)) {
				continue;
			}

			if (rawTarget.startsWith("#")) {
				const fragment = rawTarget.slice(1);
				expect(
					anchors.has(fragment),
					`broken in-document anchor ${rawTarget} in docs/decisions/${entry}`,
				).toBe(true);
				checkedInternalAnchors += 1;
				continue;
			}

			const [relativeFilePath, fragment] = rawTarget.split("#");
			if (!relativeFilePath) {
				continue;
			}

			const resolved = resolve(dirname(filePath), relativeFilePath);
			expect(
				await pathExists(resolved),
				`broken relative link ${rawTarget} (resolved: ${resolved}) in docs/decisions/${entry}`,
			).toBe(true);
			checkedRelativeLinks += 1;

			if (fragment && resolved.endsWith(".md")) {
				let targetAnchors = targetAnchorCache.get(resolved);
				if (!targetAnchors) {
					targetAnchors = extractHeadingAnchors(
						await readFile(resolved, "utf8"),
					);
					targetAnchorCache.set(resolved, targetAnchors);
				}
				expect(
					targetAnchors.has(fragment),
					`broken cross-file anchor ${rawTarget} in docs/decisions/${entry}`,
				).toBe(true);
			}
		}
	}

	expect(checkedRelativeLinks).toBeGreaterThan(25);
	expect(checkedInternalAnchors).toBeGreaterThanOrEqual(INVESTIGATION_IDS.length);
});

const extractH2Section = (markdown: string, prefix: string): string | null => {
	const chunks = markdown.split(/^## /gmu);
	for (const chunk of chunks.slice(1)) {
		if (chunk.startsWith(prefix)) {
			return chunk;
		}
	}
	return null;
};

test("covers Q08 and E01-E09 with required headings and verifies #425 file boundaries", async () => {
	const content = await readFile(boundedUiRecordPath, "utf8");

	for (const id of INVESTIGATION_IDS) {
		const section = extractH2Section(content, `${id}:`);
		expect(section, `missing section for ${id}`).not.toBeNull();
		expect(section, `${id} missing Disposition`).toContain("- **Disposition:**");
		expect(section, `${id} missing Current verified baseline`).toContain(
			"- **Current verified baseline on `main`:**",
		);
		expect(section, `${id} missing Evidence & code pointers`).toContain(
			"- **Evidence & code pointers:**",
		);
		expect(section, `${id} missing Non-negotiable constraints`).toContain(
			"- **Non-negotiable constraints:**",
		);
		expect(section, `${id} missing Concrete reopen gate`).toContain(
			"- **Concrete reopen gate:**",
		);
	}

	// Verify the deleted #425 selector file stays absent anywhere under
	// frontend/src (including its historical path components/ui/), while the
	// behavioral column-visibility suites remain present to own runtime behavior.
	expect(
		await pathExists(
			join(root, "frontend/src/components/ui/list-column-selector.tsx"),
		),
	).toBe(false);
	expect(
		await findNamedFiles(join(root, "frontend/src"), "list-column-selector.tsx"),
	).toEqual([]);
	expect(
		await pathExists(
			join(
				root,
				"frontend/src/components/list-columns-provider.integration.test.tsx",
			),
		),
	).toBe(true);
	expect(
		await pathExists(
			join(root, "frontend/e2e/tests/list-column-selection.spec.ts"),
		),
	).toBe(true);
});

test("keeps bounded UI investigation decisions discoverable via clickable links in index and frontend AGENTS.md", async () => {
	const [readme, frontendAgents] = await Promise.all([
		readFile(decisionsReadmePath, "utf8"),
		readFile(frontendAgentsPath, "utf8"),
	]);

	expect(extractRenderedLinks(readme)).toContain(
		"./bounded-ui-investigations.md",
	);
	expect(extractRenderedLinks(frontendAgents)).toContain(
		"../docs/decisions/bounded-ui-investigations.md",
	);
	expect(
		await pathExists(
			resolve(
				dirname(frontendAgentsPath),
				"../docs/decisions/bounded-ui-investigations.md",
			),
		),
	).toBe(true);

	// Nonclickable markdown (comments, inline code, GFM fences, images, or
	// backslash-escaped links) must not render an <a href> or pass discoverability.
	for (const nonClickable of [
		"<!-- [Hidden](./bounded-ui-investigations.md) -->",
		'<!-- <a href="./bounded-ui-investigations.md">Hidden</a> -->',
		"Inline code: `[Hidden](../docs/decisions/bounded-ui-investigations.md)`",
		[
			"```md",
			"[Hidden](../docs/decisions/bounded-ui-investigations.md)",
			"````",
		].join("\n"),
		"![Image](../docs/decisions/bounded-ui-investigations.md)",
		"\\[Escaped](../docs/decisions/bounded-ui-investigations.md)",
	]) {
		expect(extractRenderedLinks(nonClickable)).toEqual([]);
	}
});
