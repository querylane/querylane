#!/usr/bin/env bash
# Run a frontend command in the same Linux Playwright image the visual CI job uses.
# Usage: quality/testing/playwright-container.sh [--dry-run] bun run playwright test [playwright args]
set -euo pipefail

frontend_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
playwright_version="$(bun -e 'console.log(require("playwright/package.json").version)')"
bun_version="$(bun --version)"
node_version="$(cat "${frontend_dir}/../.node-version")"
image="mcr.microsoft.com/playwright:v${playwright_version}-noble"

# Keep dependencies and build output private: a host build must not replace the
# visual harness while this container's preview server is using it.
# A private tool prefix also avoids overwriting Node already shipped in the image.
dry_run=false
if [[ "${1:-}" == --dry-run ]]; then
  dry_run=true
  shift
fi

set -- docker run --rm --ipc=host \
  --volume "${frontend_dir}:/work" \
  --volume /work/node_modules \
  --volume /work/dist \
  --workdir /work \
  --env CI=1 \
  "${image}" \
  bash -ec 'npm install --global --prefix /tmp/querylane-playwright-toolchain --silent node@"$1" bun@"$2"
    export PATH=/tmp/querylane-playwright-toolchain/bin:$PATH
    shift 2
    bun install --frozen-lockfile --ignore-scripts --cache-dir=/work/node_modules/.cache/bun
    exec "$@"' querylane-playwright "$node_version" "$bun_version" "$@"

if [[ "$dry_run" == true ]]; then
  bun -e 'console.log(JSON.stringify(process.argv.slice(1), null, 2))' "$@"
else
  exec "$@"
fi
