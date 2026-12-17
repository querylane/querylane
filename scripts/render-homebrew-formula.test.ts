import { describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const scriptPath = join(root, ".github/scripts/render-homebrew-formula.sh");

const sampleChecksums = (
	version: string,
	omit?: "darwin_arm64" | "darwin_amd64" | "linux_arm64" | "linux_amd64",
) => {
	const entries: [string, string][] = [
		[
			"a".repeat(64),
			`querylane_${version}_darwin_arm64.tar.gz`,
		],
		[
			"b".repeat(64),
			`querylane_${version}_darwin_amd64.tar.gz`,
		],
		[
			"c".repeat(64),
			`querylane_${version}_linux_arm64.tar.gz`,
		],
		[
			"d".repeat(64),
			`querylane_${version}_linux_amd64.tar.gz`,
		],
		// Noise lines present in real GoReleaser dist/checksums.txt:
		[
			"e".repeat(64),
			`querylane_${version}_darwin_arm64.tar.gz.sbom.json`,
		],
		[
			"f".repeat(64),
			`querylane_${version}_amd64.deb`,
		],
		[
			"0".repeat(64),
			`querylane-${version}-1.x86_64.rpm`,
		],
	];

	return `${entries
		.filter(([, file]) => !(omit && file === `querylane_${version}_${omit}.tar.gz`))
		.map(([sum, file]) => `${sum}  ${file}`)
		.join("\n")}\n`;
};

const runRenderer = async (args: string[]) => {
	const proc = Bun.spawn(["bash", scriptPath, ...args], {
		cwd: root,
		stderr: "pipe",
		stdout: "pipe",
	});
	const [stdout, stderr, exitCode] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	return { exitCode, stderr, stdout };
};

describe("render-homebrew-formula.sh", () => {
	test("renders a valid Ruby Homebrew formula for all 4 shipped targets", async () => {
		const dir = await mkdtemp(join(tmpdir(), "querylane-formula-"));
		try {
			const checksumsPath = join(dir, "checksums.txt");
			await writeFile(checksumsPath, sampleChecksums("0.2.0"), "utf8");

			const result = await runRenderer(["0.2.0", checksumsPath]);
			expect(result.exitCode).toBe(0);
			expect(result.stderr).toBe("");

			const formula = result.stdout;
			const expectedPlatformBlocks = [
				"  on_macos do",
				"    on_arm do",
				'      url "https://github.com/querylane/querylane/releases/download/v0.2.0/querylane_0.2.0_darwin_arm64.tar.gz"',
				`      sha256 "${"a".repeat(64)}"`,
				"    end",
				"    on_intel do",
				'      url "https://github.com/querylane/querylane/releases/download/v0.2.0/querylane_0.2.0_darwin_amd64.tar.gz"',
				`      sha256 "${"b".repeat(64)}"`,
				"    end",
				"  end",
				"",
				"  on_linux do",
				"    on_arm do",
				'      url "https://github.com/querylane/querylane/releases/download/v0.2.0/querylane_0.2.0_linux_arm64.tar.gz"',
				`      sha256 "${"c".repeat(64)}"`,
				"    end",
				"    on_intel do",
				'      url "https://github.com/querylane/querylane/releases/download/v0.2.0/querylane_0.2.0_linux_amd64.tar.gz"',
				`      sha256 "${"d".repeat(64)}"`,
				"    end",
				"  end",
			].join("\n");

			expect(formula).toContain("class Querylane < Formula");
			expect(formula).toContain('homepage "https://docs.querylane.net"');
			expect(formula).toContain('license "Apache-2.0"');
			// Assert exact paired OS/arch URL + SHA256 blocks so swapped arm64/amd64 digests fail.
			expect(formula).toContain(expectedPlatformBlocks);

			// Install, service, caveats, and test stanzas.
			expect(formula).toContain('bin.install "querylane"');
			expect(formula).toContain('run [opt_bin/"querylane", "server", "start"]');
			expect(formula).toContain("keep_alive true");
			expect(formula).toContain('log_path var/"log/querylane.log"');
			expect(formula).toContain("brew services start querylane");
			expect(formula).toContain("127.0.0.1");
			expect(formula).toContain('shell_output("#{bin}/querylane --version")');

			// Validate rendered Ruby syntax when ruby is available on PATH.
			if (Bun.which("ruby")) {
				const formulaPath = join(dir, "querylane.rb");
				await writeFile(formulaPath, formula, "utf8");
				const check = Bun.spawn(["ruby", "-c", formulaPath], {
					stderr: "pipe",
					stdout: "pipe",
				});
				const [checkOut, checkErr, checkCode] = await Promise.all([
					new Response(check.stdout).text(),
					new Response(check.stderr).text(),
					check.exited,
				]);
				expect(checkCode, checkErr).toBe(0);
				expect(checkOut).toContain("Syntax OK");
			}
		} finally {
			await rm(dir, { force: true, recursive: true });
		}
	});

	for (const missingTarget of [
		"darwin_arm64",
		"darwin_amd64",
		"linux_arm64",
		"linux_amd64",
	] as const) {
		test(`fails loudly when ${missingTarget} checksum is missing`, async () => {
			const dir = await mkdtemp(join(tmpdir(), "querylane-formula-"));
			try {
				const checksumsPath = join(dir, "checksums.txt");
				await writeFile(
					checksumsPath,
					sampleChecksums("1.4.0", missingTarget),
					"utf8",
				);

				const result = await runRenderer(["1.4.0", checksumsPath]);
				expect(result.exitCode).not.toBe(0);
				expect(result.stderr).toContain(
					`missing checksum for querylane_1.4.0_${missingTarget}.tar.gz`,
				);
			} finally {
				await rm(dir, { force: true, recursive: true });
			}
		});
	}

	test("fails when required arguments are omitted", async () => {
		const noArgs = await runRenderer([]);
		expect(noArgs.exitCode).not.toBe(0);
		expect(noArgs.stderr).toContain("version required");

		const noChecksums = await runRenderer(["0.2.0"]);
		expect(noChecksums.exitCode).not.toBe(0);
		expect(noChecksums.stderr).toContain("checksums.txt required");
	});
});
