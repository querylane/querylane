#!/usr/bin/env bash
set -euo pipefail
export TURBO_DOM_PARSER=native
root="$RUNNER_TEMP/dom-matrix"
for side in happy turbo beta; do
  sha=f30babca85362628626c76ef4e2258aea8973302
  if [[ "$side" == happy ]]; then
    sha=2545c369b68d7683e9257f0a08afbbcd4d6fcdd2
  fi
  mkdir -p "$root/$side"
  git archive "$sha" | tar -x -C "$root/$side"
  if [[ "$side" != happy ]]; then
    cp .ci-dom-benchmark/rstest.*.ts "$root/$side/frontend/"
  fi
  if [[ "$side" == beta ]]; then
    cp .ci-dom-benchmark/{package.json,bun.lock} "$root/$side/frontend/"
  fi
  (cd "$root/$side/frontend"; bun install --frozen-lockfile --ignore-scripts)
done
uname -a
lscpu
node --version
bun --version
case "${1:-}" in
  emulator) variants=(happy-012-threads turbo-012-threads happy-beta-threads jsdom-beta-threads ctrl-stock-beta-threads ctrl-rtl-beta-threads) ;;
  runner) variants=(turbo-012-threads turbo-012-vmthreads turbo-beta-threads turbo-beta-vmthreads turbo-beta-vmforks) ;;
  vm-comparison) variants=(turbo-beta-vmthreads happy-012-vmthreads happy-beta-vmthreads jsdom-beta-vmthreads ctrl-rtl-beta-vmthreads) ;;
  *) exit 2 ;;
esac
python3 .ci-dom-benchmark/benchmark.py --root "$root" --rounds 5 --warmups 3 --tag hosted "${variants[@]}"
