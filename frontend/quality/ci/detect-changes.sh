#!/usr/bin/env bash
set -euo pipefail

paths="$RUNNER_TEMP/frontend-paths"
git diff --no-renames --name-only -z "$BASE_SHA...$HEAD_SHA" > "$paths"
bash "$(dirname "${BASH_SOURCE[0]}")/frontend-changes.sh" < "$paths" >> "$GITHUB_OUTPUT"
