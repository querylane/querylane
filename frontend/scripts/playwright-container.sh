#!/usr/bin/env bash
# Run a frontend command in the same Linux Playwright image the visual CI job uses.
# Usage: scripts/playwright-container.sh bun run test:visual [playwright args]
set -euo pipefail

frontend_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
playwright_version="$(bun -e 'console.log(require("playwright/package.json").version)')"
bun_version="$(bun --version)"
node_version="$(cat "${frontend_dir}/../.node-version")"
image="mcr.microsoft.com/playwright:v${playwright_version}-noble"

# Keep dependencies and build output private: a host build must not replace the
# visual harness while this container's preview server is using it.
# A private tool prefix also avoids overwriting Node already shipped in the image.
docker run --rm --ipc=host \
  --volume "${frontend_dir}:/work" \
  --volume /work/node_modules \
  --volume /work/dist \
  --workdir /work \
  --env CI=1 \
  --env "QUERYLANE_RENDERER=${QUERYLANE_RENDERER:-react}" \
  "${image}" \
  bash -c "npm install --global --prefix /tmp/querylane-playwright-toolchain --silent node@${node_version} bun@${bun_version} \
    && export PATH=/tmp/querylane-playwright-toolchain/bin:\$PATH \
    && bun install --frozen-lockfile --ignore-scripts \
    && $*"
