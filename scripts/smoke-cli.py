#!/usr/bin/env python3
"""Smoke-test the standalone Querylane CLI binary (or a verified .tar.gz release archive)."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tarfile
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def check(condition, message):
    """Fail loudly even when Python runs with -O / PYTHONOPTIMIZE=1."""
    if not condition:
        raise RuntimeError(message)


def smoke(binary, expected_version=None):
    binary = str(Path(binary).resolve())
    with tempfile.TemporaryDirectory(prefix="querylane-cli-") as directory:
        env = {
            key: value
            for key, value in os.environ.items()
            if not key.startswith("QUERYLANE_")
        }
        env.update(HOME=directory, USERPROFILE=directory)

        def invoke(*args):
            return subprocess.run(
                [binary, *args],
                cwd=directory,
                env=env,
                capture_output=True,
                text=True,
                timeout=20,
            )

        version = invoke("--version")
        check(version.returncode == 0, f"--version failed: {version.stderr}")
        if expected_version:
            check(
                version.stdout.strip() == expected_version,
                f"expected version {expected_version!r}, got {version.stdout.strip()!r}",
            )

        help_result = invoke("--help")
        check(help_result.returncode == 0, f"--help failed: {help_result.stderr}")
        check("server" in help_result.stdout, f"--help missing server: {help_result.stdout}")
        check("migrate" in help_result.stdout, f"--help missing migrate: {help_result.stdout}")

        invalid_flag = invoke("--not-a-querylane-flag")
        check(invalid_flag.returncode != 0, "Unknown flags must fail with non-zero exit")

        config = Path(directory) / "config.yaml"
        config.write_text("http:\n  access_log: false\n", encoding="utf-8")

        # Verify occupied-port failure exits non-zero and logs the listen error once.
        with socket.socket() as reserved:
            reserved.bind(("127.0.0.1", 0))
            port = reserved.getsockname()[1]
            reserved.listen()
            conflict = invoke(
                "server",
                "start",
                "--config",
                str(config),
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
            )
            check(
                conflict.returncode != 0,
                "An occupied port must exit non-zero, not report success",
            )
            combined = conflict.stdout + conflict.stderr
            check(
                combined.count("address already in use") == 1,
                f"Listen failure must be reported once, got output:\n{combined}",
            )

        # Verify malformed config fails with non-zero exit.
        invalid_config = Path(directory) / "invalid.yaml"
        invalid_config.write_text("http:\n  port: not-a-port\n", encoding="utf-8")
        check(
            invoke("server", "start", "--config", str(invalid_config)).returncode != 0,
            "Invalid YAML config must fail with non-zero exit",
        )

        log_path = Path(directory) / "server.log"
        process = None
        html = ""
        base = ""
        with log_path.open("w+", encoding="utf-8") as log:
            try:
                for attempt in range(3):
                    # Use a fresh port, retrying only genuine bind conflicts.
                    with socket.socket() as available:
                        available.bind(("127.0.0.1", 0))
                        port = available.getsockname()[1]
                    base = f"http://127.0.0.1:{port}"
                    log.seek(0)
                    log.truncate()
                    process = subprocess.Popen(
                        [
                            binary,
                            "server",
                            "start",
                            "--config",
                            str(config),
                            "--host",
                            "127.0.0.1",
                            "--port",
                            str(port),
                        ],
                        cwd=directory,
                        env=env,
                        stdout=log,
                        stderr=log,
                    )
                    deadline = time.monotonic() + 30
                    ready = False
                    while True:
                        if process.poll() is not None:
                            log.seek(0)
                            output = log.read()
                            if (
                                attempt < 2
                                and "bind:" in output
                                and "address already in use" in output
                            ):
                                print(
                                    "Retrying smoke server after a bind conflict",
                                    file=sys.stderr,
                                )
                                break
                            raise RuntimeError(
                                f"Server exited before becoming ready:\n{output}"
                            )
                        try:
                            with urlopen(base, timeout=1) as response:
                                html = response.read().decode("utf-8")
                                check(
                                    response.status == 200,
                                    f"Expected HTTP 200 for /, got {response.status}",
                                )
                            ready = True
                            break
                        except URLError as error:
                            if time.monotonic() >= deadline:
                                raise RuntimeError(
                                    "Server did not become ready in time"
                                ) from error
                            time.sleep(0.1)
                    if ready:
                        break
                else:
                    raise RuntimeError("Server could not bind a port after 3 attempts")

                # Embedded Web UI HTML and local bundled JS assets.
                check("querylane" in html.lower(), "Embedded UI HTML is missing")
                assets = re.findall(r'<script[^>]+src="([^"]+)"', html)
                check(bool(assets), "No bundled JavaScript assets found in index HTML")
                for asset in assets:
                    check(asset.startswith("/"), f"UI asset must be local: {asset}")
                    with urlopen(base + asset, timeout=5) as response:
                        check(
                            "javascript" in response.headers.get("Content-Type", ""),
                            f"Unexpected content type for {asset}: {response.headers}",
                        )
                        check(len(response.read()) > 0, f"Empty asset body for {asset}")

                # SPA deep link fallback serves the same HTML shell.
                with urlopen(
                    base + "/instances/local/databases/postgres", timeout=5
                ) as response:
                    check(
                        response.read().decode("utf-8") == html,
                        "SPA deep links must serve the embedded UI shell",
                    )

                # OnboardingService ConnectRPC responds in bootstrap mode.
                onboarding_req = Request(
                    base
                    + "/querylane.console.v1alpha1.OnboardingService/GetOnboardingState",
                    data=b"{}",
                    headers={"Content-Type": "application/json"},
                )
                with urlopen(onboarding_req, timeout=5) as response:
                    state = json.load(response)
                    check(
                        not state.get("isConfigured", False),
                        f"Expected unconfigured bootstrap state, got: {state}",
                    )

                # ConsoleService ConnectRPC reports failed_precondition before meta-DB setup.
                console_req = Request(
                    base + "/querylane.console.v1alpha1.ConsoleService/GetConsoleConfig",
                    data=b"{}",
                    headers={"Content-Type": "application/json"},
                )
                try:
                    with urlopen(console_req, timeout=5) as response:
                        raise RuntimeError(
                            f"Expected failed_precondition in bootstrap mode, got HTTP {response.status}"
                        )
                except HTTPError as error:
                    body = error.read().decode("utf-8", errors="replace")
                    check(
                        error.code == 400,
                        f"Expected HTTP 400 (Connect failed_precondition), got {error.code}: {body}",
                    )
                    payload = json.loads(body)
                    check(
                        payload.get("code") == "failed_precondition",
                        f"Expected failed_precondition code, got: {payload}",
                    )

                # Graceful shutdown on SIGTERM exits 0.
                process.terminate()
                exit_code = process.wait(timeout=20)
                process = None
                check(
                    exit_code == 0,
                    f"Graceful SIGTERM shutdown must exit 0, got {exit_code}",
                )
            except Exception:
                log.seek(0)
                output = log.read()
                if output:
                    sys.stderr.write(output)
                raise
            finally:
                if process is not None and process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait(timeout=5)

    print(
        f"PASS: {version.stdout.strip()} — version, help, invalid flags, occupied-port exit, "
        "embedded UI, SPA deep links, onboarding/console RPCs, graceful shutdown"
    )


def verify_and_extract_archive(dist_dir, version, target, extract_dir):
    dist = Path(dist_dir)
    archive_name = f"querylane_{version}_{target}.tar.gz"
    archive_path = dist / archive_name
    checksums_path = dist / "checksums.txt"

    if not archive_path.is_file():
        raise RuntimeError(f"Release archive not found: {archive_path}")
    if not checksums_path.is_file():
        raise RuntimeError(f"checksums.txt not found: {checksums_path}")

    checksums = {}
    for line in checksums_path.read_text(encoding="utf-8").splitlines():
        parts = line.split()
        if len(parts) == 2:
            checksums[parts[1]] = parts[0]

    expected = checksums.get(archive_name)
    if not expected:
        raise RuntimeError(f"Missing checksum for {archive_name} in {checksums_path}")

    actual = hashlib.sha256(archive_path.read_bytes()).hexdigest()
    if actual != expected:
        raise RuntimeError(
            f"Checksum mismatch for {archive_name}: expected {expected}, got {actual}"
        )

    binary_path = Path(extract_dir) / "querylane"
    with tarfile.open(archive_path, "r:gz") as archive:
        member = None
        for entry in archive.getmembers():
            if entry.isfile() and Path(entry.name).name == "querylane":
                member = entry
                break
        if member is None:
            raise RuntimeError(f"Binary 'querylane' not found in {archive_name}")
        extracted = archive.extractfile(member)
        if extracted is None:
            raise RuntimeError(f"Unable to read 'querylane' from {archive_name}")
        binary_path.write_bytes(extracted.read())
    binary_path.chmod(0o755)
    return binary_path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "target_path",
        help="Path to the standalone querylane binary, or dist/ directory when --archive-target is set",
    )
    parser.add_argument("expected_version", nargs="?", help="Expected --version output")
    parser.add_argument(
        "--archive-target",
        help="Verify and extract querylane_<version>_<os>_<arch>.tar.gz from target_path before smoke testing",
    )
    args = parser.parse_args()

    if args.archive_target:
        if not args.expected_version:
            parser.error("expected_version is required when --archive-target is set")
        with tempfile.TemporaryDirectory(prefix="querylane-extract-") as extract_dir:
            binary = verify_and_extract_archive(
                args.target_path,
                args.expected_version,
                args.archive_target,
                extract_dir,
            )
            smoke(binary, args.expected_version)
    else:
        smoke(args.target_path, args.expected_version)


if __name__ == "__main__":
    main()
