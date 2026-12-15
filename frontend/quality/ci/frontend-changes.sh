#!/usr/bin/env bash
set -euo pipefail

frontend=false
while IFS= read -r -d '' path; do
  case "$path" in
    frontend/*|.github/workflows/frontend-*.yml|.github/workflows/release.yml) frontend=true ;;
    .github/*.[sS][hH]|.github/*.[tT][sS]|.github/*.[pP][yY]) frontend=true ;;
    */*) ;;
    *) frontend=true ;;
  esac
done
printf 'frontend=%s\n' "$frontend"
