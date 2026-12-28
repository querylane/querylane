#!/usr/bin/env python3
"""Unit tests for scripts/smoke-cli.py."""

import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest


FAKE_CLI_SCRIPT = """#!/usr/bin/env python3
from http.server import BaseHTTPRequestHandler, HTTPServer
import os
from pathlib import Path
import signal
import socket
import sys

args = sys.argv[1:]
if args == ["--version"]:
    print("1.2.3")
    sys.exit(0)
if args == ["--help"]:
    print("Commands:\\n  server\\n  migrate")
    sys.exit(0)
if args == ["--not-a-querylane-flag"]:
    sys.exit(2)

if "--config" in args:
    cfg_path = Path(args[args.index("--config") + 1])
    if "not-a-port" in cfg_path.read_text(encoding="utf-8"):
        print("invalid config", file=sys.stderr)
        sys.exit(1)

port = int(args[args.index("--port") + 1])
conflict_mode = os.environ.get("SMOKE_CONFLICT_MODE", "normal")

# Check whether the port is occupied (for the deliberate conflict test).
probe = socket.socket()
try:
    probe.bind(("127.0.0.1", port))
except OSError:
    if conflict_mode == "exit-zero":
        print("bind: address already in use", file=sys.stderr)
        sys.exit(0)
    if conflict_mode == "double-log":
        print("bind: address already in use", file=sys.stderr)
        print("bind: address already in use", file=sys.stderr)
        sys.exit(1)
    print("querylane: error: bind: address already in use", file=sys.stderr)
    sys.exit(1)
finally:
    probe.close()

attempts_file = Path(os.environ["SMOKE_ATTEMPTS"])
attempts = int(attempts_file.read_text()) + 1 if attempts_file.exists() else 1
attempts_file.write_text(str(attempts))

failure = os.environ.get("SMOKE_FAILURE", "none")
if failure == "always" or (failure == "once" and attempts == 1):
    print("querylane: error: listen tcp 127.0.0.1:0: bind: address already in use", file=sys.stderr)
    sys.exit(1)
if failure == "other":
    print("querylane: error: config could not be read", file=sys.stderr)
    sys.exit(1)

class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *a):
        pass

    def do_GET(self):
        self.send_response(200)
        if self.path == "/app.js":
            body = b"console.log('querylane');"
            self.send_header("Content-Type", "application/javascript")
        else:
            body = b'<!doctype html><title>Querylane</title><script src="/app.js"></script>'
            self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", "0")))
        if self.path.endswith("/GetOnboardingState"):
            body = b'{"isConfigured":false}'
            self.send_response(200)
        elif self.path.endswith("/GetConsoleConfig"):
            body = b'{"code":"failed_precondition","message":"database not configured"}'
            self.send_response(400)
        else:
            body = b"{}"
            self.send_response(404)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
HTTPServer(("127.0.0.1", port), Handler).serve_forever()
"""


class SmokeCLITest(unittest.TestCase):
    def run_smoke(
        self,
        failure="none",
        *,
        archive_target=None,
        corrupt=False,
        omit_checksum=False,
        conflict_mode="normal",
    ):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            attempts = root / "attempts.txt"
            binary = root / "querylane"
            binary.write_text(FAKE_CLI_SCRIPT, encoding="utf-8")
            binary.chmod(0o755)

            command = [sys.executable, "scripts/smoke-cli.py", str(binary), "1.2.3"]
            if archive_target:
                archive = root / f"querylane_1.2.3_{archive_target}.tar.gz"
                with tarfile.open(archive, "w:gz") as package:
                    package.add(binary, arcname="querylane")
                if omit_checksum:
                    (root / "checksums.txt").write_text("", encoding="utf-8")
                else:
                    checksum = (
                        "0" * 64
                        if corrupt
                        else hashlib.sha256(archive.read_bytes()).hexdigest()
                    )
                    (root / "checksums.txt").write_text(
                        f"{checksum}  {archive.name}\n", encoding="utf-8"
                    )
                command = [
                    sys.executable,
                    "scripts/smoke-cli.py",
                    str(root),
                    "1.2.3",
                    "--archive-target",
                    archive_target,
                ]

            result = subprocess.run(
                command,
                env={
                    **os.environ,
                    "SMOKE_ATTEMPTS": str(attempts),
                    "SMOKE_FAILURE": failure,
                    "SMOKE_CONFLICT_MODE": conflict_mode,
                },
                capture_output=True,
                text=True,
                timeout=15,
            )
            return result, int(attempts.read_text()) if attempts.exists() else 0

    def test_retries_a_bind_conflict_on_a_new_port(self):
        result, attempts = self.run_smoke("once")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(attempts, 2)
        self.assertIn("PASS:", result.stdout)

    def test_stops_after_three_bind_conflicts(self):
        result, attempts = self.run_smoke("always")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(attempts, 3)
        self.assertIn("address already in use", result.stderr)

    def test_does_not_retry_unrelated_startup_errors(self):
        result, attempts = self.run_smoke("other")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(attempts, 1)
        self.assertIn("config could not be read", result.stderr)

    def test_fails_when_occupied_port_exits_zero(self):
        result, attempts = self.run_smoke("none", conflict_mode="exit-zero")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(attempts, 0)
        self.assertIn("occupied port must exit non-zero", result.stderr)

    def test_fails_when_listen_failure_is_logged_twice(self):
        result, attempts = self.run_smoke("none", conflict_mode="double-log")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(attempts, 0)
        self.assertIn("reported once", result.stderr)

    def test_runs_the_binary_from_a_verified_release_archive(self):
        result, attempts = self.run_smoke("none", archive_target="linux_amd64")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(attempts, 1)

    def test_rejects_a_corrupted_archive_before_execution(self):
        result, attempts = self.run_smoke(
            "none", archive_target="linux_amd64", corrupt=True
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(attempts, 0)
        self.assertIn("Checksum mismatch", result.stderr)

    def test_rejects_missing_archive_checksum(self):
        result, attempts = self.run_smoke(
            "none", archive_target="darwin_arm64", omit_checksum=True
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(attempts, 0)
        self.assertIn("Missing checksum", result.stderr)

    def test_still_enforces_checks_under_python_optimize(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            attempts = root / "attempts.txt"
            binary = root / "querylane"
            binary.write_text(FAKE_CLI_SCRIPT, encoding="utf-8")
            binary.chmod(0o755)
            result = subprocess.run(
                [sys.executable, "-O", "scripts/smoke-cli.py", str(binary), "1.2.3"],
                env={
                    **os.environ,
                    "PYTHONOPTIMIZE": "1",
                    "SMOKE_ATTEMPTS": str(attempts),
                    "SMOKE_FAILURE": "none",
                    "SMOKE_CONFLICT_MODE": "exit-zero",
                },
                capture_output=True,
                text=True,
                timeout=15,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("occupied port must exit non-zero", result.stderr)

    def _parse_yaml_list_items(self, text: str, section_pattern: str) -> list[str]:
        match = re.search(section_pattern, text, re.MULTILINE)
        self.assertIsNotNone(match, f"Missing expected section: {section_pattern}")
        items: list[str] = []
        base_indent: int | None = None
        for line in text[match.end() :].splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            indent = len(line) - len(line.lstrip(" "))
            if base_indent is None:
                if not stripped.startswith("- "):
                    break
                base_indent = indent
            if indent < base_indent or (
                indent == base_indent and not stripped.startswith("- ")
            ):
                break
            if indent == base_indent and stripped.startswith("- "):
                items.append(stripped[2:].strip())
        return items

    def _create_guard_sandbox(self, tmp: str) -> tuple[Path, Path, Path]:
        sandbox = Path(tmp) / "workspace"
        sandbox.mkdir()
        shutil.copy2("Taskfile.yaml", sandbox / "Taskfile.yaml")
        shutil.copy2(".goreleaser.yaml", sandbox / ".goreleaser.yaml")
        shutil.copytree("taskfiles", sandbox / "taskfiles")
        (sandbox / "scripts").mkdir()
        shutil.copy2(
            "scripts/check-embedded-ui-env.sh",
            sandbox / "scripts" / "check-embedded-ui-env.sh",
        )
        (sandbox / "frontend" / "dist").mkdir(parents=True)
        (sandbox / "backend" / "frontend" / "dist").mkdir(parents=True)
        (sandbox / "backend" / "frontend" / "dist" / "sentinel.txt").write_text(
            "keep", encoding="utf-8"
        )

        decoy_dir = Path(tmp) / "bin"
        decoy_dir.mkdir()
        invoked_marker = Path(tmp) / "decoy-invoked.txt"
        for tool in ("bun", "goreleaser"):
            decoy = decoy_dir / tool
            decoy.write_text(
                f"#!/bin/sh\necho {tool} >> '{invoked_marker}'\nexit 0\n",
                encoding="utf-8",
            )
            decoy.chmod(0o755)
        git_decoy = decoy_dir / "git"
        git_decoy.write_text("#!/bin/sh\necho test-branch\n", encoding="utf-8")
        git_decoy.chmod(0o755)
        return sandbox, decoy_dir, invoked_marker

    def _run_guarded_command_sequence(self, commands: list[str]) -> None:
        self.assertTrue(commands, "Expected at least one command")
        with tempfile.TemporaryDirectory() as tmp:
            sandbox, decoy_dir, invoked_marker = self._create_guard_sandbox(tmp)
            env = {
                **os.environ,
                "PATH": f"{decoy_dir}:{os.environ.get('PATH', '')}",
                "PUBLIC_API_BASE_URL": "https://evil.example",
            }
            failed = False
            for command in commands:
                result = subprocess.run(
                    ["sh", "-c", command],
                    cwd=sandbox,
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=15,
                )
                if result.returncode != 0:
                    failed = True
                    self.assertIn("PUBLIC_API_BASE_URL", result.stderr)
                    break
            self.assertTrue(
                failed,
                f"Expected command sequence to fail closed on PUBLIC_API_BASE_URL: {commands}",
            )
            self.assertFalse(
                invoked_marker.exists(),
                f"Build tool was invoked before guard rejected PUBLIC_API_BASE_URL: {invoked_marker.read_text() if invoked_marker.exists() else ''}",
            )
            self.assertTrue(
                (sandbox / "backend" / "frontend" / "dist" / "sentinel.txt").exists(),
                "Guard failure must occur before modifying staged frontend dist",
            )

    def test_embedded_ui_env_guard_blocks_public_api_base_url_and_dotenv_files(self):
        guard = Path("scripts/check-embedded-ui-env.sh").resolve()
        self.assertTrue(os.access(guard, os.X_OK), f"{guard} must be executable")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "frontend").mkdir()
            (root / "frontend" / ".env.sample").write_text(
                "PUBLIC_API_BASE_URL=http://localhost:8080\n",
                encoding="utf-8",
            )
            clean_env = {
                key: value
                for key, value in os.environ.items()
                if key != "PUBLIC_API_BASE_URL"
            }
            ok = subprocess.run(
                [str(guard)],
                cwd=root,
                env=clean_env,
                capture_output=True,
                text=True,
                timeout=15,
            )
            self.assertEqual(ok.returncode, 0, ok.stderr)

            bad_url = subprocess.run(
                [str(guard)],
                cwd=root,
                env={**clean_env, "PUBLIC_API_BASE_URL": "https://evil.example"},
                capture_output=True,
                text=True,
                timeout=15,
            )
            self.assertNotEqual(bad_url.returncode, 0)
            self.assertIn("PUBLIC_API_BASE_URL", bad_url.stderr)

            for dotenv_name in (".env.local", ".env.development"):
                dotenv_path = root / "frontend" / dotenv_name
                dotenv_path.write_text(
                    "PUBLIC_API_BASE_URL=https://evil.example\n",
                    encoding="utf-8",
                )
                try:
                    bad_dotenv = subprocess.run(
                        [str(guard)],
                        cwd=root,
                        env=clean_env,
                        capture_output=True,
                        text=True,
                        timeout=15,
                    )
                    self.assertNotEqual(bad_dotenv.returncode, 0)
                    self.assertIn(f"frontend/{dotenv_name}", bad_dotenv.stderr)
                finally:
                    dotenv_path.unlink()

    def test_cli_taskfile_and_goreleaser_enforce_same_origin_guard_before_build(self):
        taskfile = Path("taskfiles/cli.yaml").read_text(encoding="utf-8")
        self.assertNotRegex(
            taskfile,
            r"(?m)^vars:\s*\n",
            "taskfiles/cli.yaml must scope CLI_VERSION to CLI tasks so unrelated tasks work without Bun",
        )

        prepare_cmds = self._parse_yaml_list_items(
            taskfile,
            r"^  prepare-frontend:\n(?:    .*\n)*?    cmds:\n",
        )
        snapshot_cmds = self._parse_yaml_list_items(
            taskfile,
            r"^  snapshot:\n(?:    .*\n)*?    cmds:\n",
        )
        goreleaser = Path(".goreleaser.yaml").read_text(encoding="utf-8")
        goreleaser_hooks = self._parse_yaml_list_items(
            goreleaser,
            r"^before:\n  hooks:\n",
        )

        self._run_guarded_command_sequence(prepare_cmds)
        self._run_guarded_command_sequence(snapshot_cmds)
        self._run_guarded_command_sequence(goreleaser_hooks)

        if shutil.which("task") is not None:
            with tempfile.TemporaryDirectory() as tmp:
                sandbox, decoy_dir, invoked_marker = self._create_guard_sandbox(tmp)
                env = {
                    **os.environ,
                    "PATH": f"{decoy_dir}:{os.environ.get('PATH', '')}",
                    "PUBLIC_API_BASE_URL": "https://evil.example",
                }
                for target in ("cli:prepare-frontend", "cli:snapshot"):
                    result = subprocess.run(
                        ["task", target],
                        cwd=sandbox,
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=15,
                    )
                    self.assertNotEqual(result.returncode, 0, f"task {target} must fail")
                    self.assertIn("PUBLIC_API_BASE_URL", result.stderr)
                self.assertFalse(
                    invoked_marker.exists(),
                    "task invoked bun/goreleaser before failing on PUBLIC_API_BASE_URL",
                )
                self.assertTrue(
                    (sandbox / "backend" / "frontend" / "dist" / "sentinel.txt").exists(),
                    "task guard failure must occur before modifying staged frontend dist",
                )


if __name__ == "__main__":
    unittest.main()
