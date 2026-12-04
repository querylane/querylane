import argparse
import json
import os
import re
import statistics
import subprocess
import time
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--root", type=Path, required=True)
parser.add_argument("--rounds", type=int, default=5)
parser.add_argument("--warmups", type=int, default=3)
parser.add_argument("--tag", default="local")
parser.add_argument("variants", nargs="*")
opts = parser.parse_args()
root = opts.root.resolve()
runs = root / opts.tag
runs.mkdir(exist_ok=True)
cases = {
    "happy-012-threads": ("happy", "happy-dom", "threads"),
    "happy-012-vmthreads": ("happy", "happy-dom", "vmThreads"),
    "turbo-012-vmthreads": ("turbo", "turbo", "vmThreads"),
    "turbo-012-threads": ("turbo", "turbo", "threads"),
    "turbo-beta-threads": ("beta", "turbo", "threads"),
    "turbo-beta-vmthreads": ("beta", "turbo", "vmThreads"),
    "turbo-beta-vmforks": ("beta", "turbo", "vmForks"),
    "happy-beta-threads": ("beta", "happy-dom", "threads"),
    "happy-beta-vmthreads": ("beta", "happy-dom", "vmThreads"),
    "jsdom-beta-threads": ("beta", "jsdom", "threads"),
    "jsdom-beta-vmthreads": ("beta", "jsdom", "vmThreads"),
    "ctrl-stock-beta-threads": ("beta", "ctrl-stock", "threads"),
    "ctrl-rtl-beta-threads": ("beta", "ctrl-rtl", "threads"),
    "ctrl-rtl-beta-vmthreads": ("beta", "ctrl-rtl", "vmThreads"),
}
suites = {"unit": (820, 127), "integration": (257, 55)}
def test(variant, suite, run):
    tree, dom, workers = cases[variant]
    cmd = ["bun", "run", "rstest", "--bail=0", "--reporters=md", "--pool.type", workers]
    if tree == "happy":
        cmd += ["--config", f"rstest.{suite}.config.ts"]
        if suite == "unit":
            cmd += ["src/"]
    else:
        cmd += ["--config", "rstest.matrix.config.ts"]
    env = os.environ | {
        "BENCH_DOM": dom, "BENCH_SUITE": suite, "NO_COLOR": "1", "TURBO_DOM_PARSER": "native",
        "CI": "true",
    }
    env.pop("FORCE_COLOR", None)
    path = runs / f"{run}-{variant}-{suite}.log"
    with path.open("wb") as log:
        start = time.monotonic()
        try:
            proc = subprocess.run(cmd, cwd=root / tree / "frontend", env=env,
                stdout=log, stderr=subprocess.STDOUT, timeout=140)
            rc = proc.returncode
        except subprocess.TimeoutExpired:
            rc = 124
        elapsed = time.monotonic() - start
    summaries = []
    for m in re.finditer(r"```json\n(.*?)\n```", path.read_text(errors="replace"), re.S):
        try:
            summaries.append(json.loads(m.group(1)))
        except ValueError:
            pass
    s = next((s for s in summaries if "counts" in s), {})
    c = s.get("counts", {})
    total, files = suites[suite]
    ok = (rc == 0 and s.get("status") in ("pass", "passed") and c.get("passedTests") == total
          and c.get("testFiles") == files and c.get("tests") == total
          and all(c.get(k) == 0 for k in ("failedFiles", "failedTests", "skippedTests", "todoTests")))
    row = {"variant": variant, "suite": suite, "run": run, "wall_s": round(elapsed, 4), "ok": ok,
           "rc": rc, "counts": c, "durationMs": s.get("durationMs")}
    print(f"{run:8} {variant:24} {suite:11} {elapsed:7.2f}s {'PASS' if ok else 'FAILED'} {c}", flush=True)
    if not ok and not c:
        print(path.read_text(errors="replace")[-1800:], flush=True)
    with (runs / "samples.jsonl").open("a") as f:
        print(json.dumps(row), file=f)
    return row
variants = opts.variants or list(cases)
qualified = []
for variant in variants:
    qualification = [test(variant, suite, "qualify") for suite in suites]
    if all(r["ok"] for r in qualification):
        qualified.append(variant)

for i in range(1, opts.warmups):
    for v in qualified:
        for suite in suites:
            test(v, suite, f"warm-{i}")

samples = {v: [] for v in qualified}
all_pass = dict.fromkeys(qualified, True)
for i in range(opts.rounds):
    for v in qualified[i % max(1, len(qualified)):] + qualified[:i % max(1, len(qualified))]:
        batch = [test(v, suite, f"round-{i+1}") for suite in suites]
        all_pass[v] &= all(r["ok"] for r in batch)
        samples[v].append(sum(r["wall_s"] for r in batch))
result = {v: {"valid": all_pass[v], "median_s": statistics.median(a), "range_s": [min(a), max(a)],
              "samples_s": a} for v, a in samples.items() if a}
(runs / "results.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result, indent=2), flush=True)
