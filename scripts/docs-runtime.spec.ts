import { afterAll, beforeAll, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { parse } from "node-html-parser";

// Exercise the production Node adapter, not the dev server or config objects.
const server = Bun.spawn(["node", "dist/server/entry.mjs"], {
	cwd: process.env.DOCS_RUNTIME_ROOT ?? new URL("..", import.meta.url).pathname,
	env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
	stdout: "pipe",
	stderr: "inherit",
});
let baseUrl: string;

beforeAll(async () => {
	const timeout = setTimeout(() => server.kill(), 30_000);
	const lines = createInterface({ input: Readable.from(server.stdout) });
	try {
		for await (const line of lines) {
			const address = line.match(
				/Server listening on (http:\/\/127\.0\.0\.1:\d+)/u,
			);
			if (address?.[1]) {
				baseUrl = address[1];
				return;
			}
		}
		throw new Error(
			"Docs server exited before becoming ready; run docs:build first.",
		);
	} finally {
		clearTimeout(timeout);
		lines.close();
	}
}, 35_000);

afterAll(async () => {
	server.kill();
	await server.exited;
});

test("search finds a secret-reference name present only in a code block", async () => {
	const response = await fetch(
		`${baseUrl}/api/docs/search?q=PRODUCTION_DATABASE_PASSWORD`,
	);
	expect(response.status).toBe(200);
	expect(await response.json()).toMatchObject({
		results: expect.arrayContaining([
			expect.objectContaining({ route: "/get-started/configure-querylane" }),
		]),
	});
});

test("llms.txt gives agents terminology, safety boundaries, and deployment links", async () => {
	const response = await fetch(`${baseUrl}/llms.txt`);
	expect(response.status).toBe(200);
	const markdown = await response.text();
	for (const guidance of [
		"Instance = a user-managed PostgreSQL server connection",
		"Database = a database inside an instance",
		"Schema = a namespace inside a database",
		"Meta database = Querylane's own persistence database, not a user instance",
		"read-first preview",
		"Do not assume write operations are supported",
		"/get-started/deploy-querylane",
		"/get-started/operate-querylane",
	]) {
		expect(markdown).toContain(guidance);
	}
});

test("JSON page index advertises a readable Markdown and JSON page", async () => {
	const index = await fetch(`${baseUrl}/api/docs/pages.json`);
	expect(index.status).toBe(200);
	expect(await index.json()).toMatchObject({
		pages: expect.arrayContaining([
			expect.objectContaining({
				route: "/get-started/configure-querylane",
				markdownUrl:
					"https://docs.querylane.net/get-started/configure-querylane.md",
				json: "https://docs.querylane.net/api/docs/pages/get-started/configure-querylane.json",
			}),
		]),
	});
	const page = await fetch(
		`${baseUrl}/api/docs/pages/get-started/configure-querylane.json`,
	);
	expect(page.status).toBe(200);
	expect(await page.json()).toMatchObject({
		route: "/get-started/configure-querylane",
		markdown: expect.stringContaining("PRODUCTION_DATABASE_PASSWORD"),
	});
	const markdown = await fetch(`${baseUrl}/get-started/configure-querylane.md`);
	expect(markdown.status).toBe(200);
	expect(await markdown.text()).toContain("PRODUCTION_DATABASE_PASSWORD");
});

test("API Markdown exposes endpoint, request, and response data to agents", async () => {
	const response = await fetch(
		`${baseUrl}/api/instance/instance-service-get-instance.md`,
	);
	expect(response.status).toBe(200);
	const markdown = await response.text();
	expect(markdown).toContain(
		"POST /querylane.console.v1alpha1.InstanceService/GetInstance",
	);
	expect(markdown).toContain(
		"Required. The name of the instance record to retrieve.",
	);
	expect(markdown).toContain("`200` — Success");
	expect(markdown).toContain('"instance":');
	expect(markdown).not.toContain("<Operation ");
	expect(markdown).not.toContain("Querylane experimental API API");
});

test("unknown docs pages fail with 404 rather than a successful fallback", async () => {
	const response = await fetch(
		`${baseUrl}/api/docs/pages/not-a-querylane-page.json`,
	);
	expect(response.status).toBe(404);
});

test("MCP initializes, searches and reads pages through its production transport", async () => {
	const call = async (method: string, params: object) => {
		const response = await fetch(`${baseUrl}/mcp`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
			},
			body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
		});
		expect(response.status).toBe(200);
		const payload = await response.json();
		expect(payload.error).toBeUndefined();
		return payload.result;
	};
	const initialized = await call("initialize", {
		protocolVersion: "2025-03-26",
		capabilities: {},
		clientInfo: { name: "querylane-runtime-test", version: "1.0.0" },
	});
	expect(initialized.capabilities).toHaveProperty("tools");
	const search = await call("tools/call", {
		name: "search_docs",
		arguments: { query: "PRODUCTION_DATABASE_PASSWORD" },
	});
	expect(search.isError).not.toBe(true);
	expect(JSON.stringify(search.content)).toContain(
		"/get-started/configure-querylane",
	);
	const page = await call("tools/call", {
		name: "get_page",
		arguments: { route: "/get-started/configure-querylane" },
	});
	expect(page.isError).not.toBe(true);
	expect(JSON.stringify(page.content)).toContain(
		"PRODUCTION_DATABASE_PASSWORD",
	);
	const invalid = await call("tools/call", {
		name: "get_page",
		arguments: { route: "/not-a-querylane-page" },
	});
	expect(invalid.isError).toBe(true);
	const oversized = await fetch(`${baseUrl}/mcp`, {
		method: "POST",
		body: "x".repeat(65_537),
	});
	expect(oversized.status).toBe(413);
});

test("the packaged image endpoint can load its platform-native Sharp dependency", async () => {
	const html = parse(await (await fetch(`${baseUrl}/get-started`)).text());
	const image = html
		.querySelector('meta[property="og:image"]')
		?.getAttribute("content");
	expect(image).toBeTruthy();
	const href = new URL(image ?? "", baseUrl).pathname;
	const response = await fetch(
		`${baseUrl}/_image?href=${encodeURIComponent(href)}&w=32&h=32&f=png`,
	);
	expect(response.status).toBe(200);
	expect(response.headers.get("content-type")).toBe("image/png");
	expect(new Uint8Array(await response.arrayBuffer()).slice(0, 8)).toEqual(
		new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
	);
});

test("docs pages expose browser narration, both exports, and the real source edit link", async () => {
	const response = await fetch(`${baseUrl}/get-started/configure-querylane`);
	expect(response.status).toBe(200);
	const page = parse(await response.text());
	expect(page.querySelector("[data-blume-narration-player]")).not.toBeNull();
	expect(page.querySelector("[data-blume-export-pdf]")).not.toBeNull();
	expect(page.querySelector("[data-blume-export-epub]")).not.toBeNull();
	expect(
		page.querySelector(
			'a[href="https://github.com/querylane/querylane/edit/main/docs/site/get-started/configure-querylane.mdx"]',
		),
	).not.toBeNull();
});

test("page metadata uses the source file's last Git commit, not the build date", async () => {
	const lastCommit = execFileSync(
		"git",
		[
			"log",
			"-1",
			"--format=%cI",
			"--",
			"docs/site/get-started/configure-querylane.mdx",
		],
		{ cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" },
	).trim();
	expect(lastCommit).not.toBe("");
	const response = await fetch(
		`${baseUrl}/api/docs/pages/get-started/configure-querylane.json`,
	);
	expect(response.status).toBe(200);
	const page = await response.json();
	expect(new Date(page.lastModified).getTime()).toBe(
		new Date(lastCommit).getTime(),
	);
});

test("page structured data uses the first Git commit as its publication date", async () => {
	const firstCommit = execFileSync(
		"git",
		[
			"log",
			"--follow",
			"--diff-filter=A",
			"--format=%cI",
			"--",
			"docs/site/get-started/configure-querylane.mdx",
		],
		{ cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" },
	)
		.trim()
		.split("\n")
		.at(-1);
	expect(firstCommit).toBeTruthy();
	const response = await fetch(`${baseUrl}/get-started/configure-querylane`);
	expect(response.status).toBe(200);
	const page = parse(await response.text());
	const structuredData = page
		.querySelectorAll('script[type="application/ld+json"]')
		.flatMap((script) => JSON.parse(script.textContent));
	expect(structuredData).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				"@graph": expect.arrayContaining([
					expect.objectContaining({
						"@type": "TechArticle",
						datePublished: new Date(firstCommit ?? "").toISOString(),
					}),
				]),
			}),
		]),
	);
});

test("instance labels show that both the keys and values must be strings", async () => {
	const response = await fetch(
		`${baseUrl}/api/instance/instance-service-create-instance`,
	);
	expect(response.status).toBe(200);
	const page = parse(await response.text());
	const labels = page
		.querySelectorAll("code")
		.find((field) => field.textContent === "labels");
	expect(labels?.nextElementSibling?.textContent).toBe("map<string, string>");
});

test("API pages render all 18 native sample languages", async () => {
	const response = await fetch(
		`${baseUrl}/api/instance/instance-service-get-instance`,
	);
	expect(response.status).toBe(200);
	const page = parse(await response.text());
	expect(
		page
			.querySelectorAll("[data-sample-lang]")
			.map((pane) => pane.getAttribute("data-sample-lang")),
	).toEqual([
		"curl",
		"python",
		"js",
		"node",
		"typescript",
		"php",
		"go",
		"java",
		"ruby",
		"powershell",
		"swift",
		"csharp",
		"dotnet",
		"c",
		"cpp",
		"kotlin",
		"rust",
		"dart",
	]);
});

test("font subsets retain fallback metrics and only preload normal cores", async () => {
	const html = await (await fetch(`${baseUrl}/get-started`)).text();
	const document = parse(html);
	const fonts = document.querySelectorAll('link[rel="preload"][as="font"]');
	expect(fonts).toHaveLength(2);
	const faces = [...html.matchAll(/@font-face\{([^}]+)\}/gu)].map(
		(match) => match[1],
	);
	// Source order matters: Astro derives one fallback metric set per family.
	expect(
		faces.some(
			(face) =>
				face?.includes('local("Arial")') &&
				face.includes("size-adjust:103.1851%"),
		),
	).toBe(true);
	expect(
		faces.some(
			(face) =>
				face?.includes('local("Courier New")') &&
				face.includes("size-adjust:99.9837%"),
		),
	).toBe(true);
	for (const link of fonts) {
		const href = link.getAttribute("href");
		expect(href).toBeTruthy();
		const face = faces.find((value) => href && value?.includes(href));
		expect(face).toContain("font-style:normal");
		expect(face).toContain("U+0020-007E");
		expect(face).toContain("font-display:swap");
	}
	for (const family of new Set(
		faces
			.filter((face) => face?.includes("src:url"))
			.map((face) => face?.split(";src:")[0]),
	)) {
		const familyFaces = faces.filter((face) => face?.startsWith(`${family};`));
		expect(familyFaces).toHaveLength(4);
		// Core and extended share one family, not separated by a fallback family.
		for (const face of familyFaces) {
			expect(face).toContain("font-display:swap");
		}
	}
});
