#!/usr/bin/env python3
"""Unit tests for scripts/smoke-cli.py."""

import hashlib
import os
from pathlib import Path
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

    def test_cli_taskfile_has_no_file_level_sh_and_rejects_public_api_base_url(self):
        taskfile = Path("taskfiles/cli.yaml").read_text(encoding="utf-8")
        self.assertNotRegex(
            taskfile,
            r"(?m)^vars:\s*\n",
            "taskfiles/cli.yaml must scope CLI_VERSION to CLI tasks so unrelated tasks work without Bun",
        )
        self.assertIn("PUBLIC_API_BASE_URL", taskfile)


if __name__ == "__main__":
    unittest.main()
