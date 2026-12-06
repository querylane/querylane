#!/bin/sh
set -eu

if [ -n "${PUBLIC_API_BASE_URL:-}" ]; then
  echo "PUBLIC_API_BASE_URL must be unset when building the embedded CLI UI (got: ${PUBLIC_API_BASE_URL})." >&2
  exit 1
fi

for f in frontend/.env frontend/.env.local frontend/.env.production frontend/.env.production.local; do
  if [ -e "$f" ]; then
    echo "$f would be baked into the embedded UI; move it aside before building." >&2
    exit 1
  fi
done
