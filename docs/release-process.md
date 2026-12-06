# Release process

This repository uses Changesets (rooted in `frontend/`) as the single version source of truth for Querylane releases, including Docker images, native binaries, Linux packages, and the Homebrew tap.

## Normal flow

1. Add a changeset file in each release-worthy PR:
   - from `frontend/`, run `bunx @changesets/cli add`
   - commit the generated file under `frontend/.changeset/`
2. Merge PRs into `main`.
3. Workflow `.github/workflows/release.yml` runs on pushes to `main`:
   - When unreleased changesets exist, `changesets/action` creates or updates the version PR (`changeset-release/main`).
   - When the version PR is merged, `release.yml` tags `vX.Y.Z` (pushed to `origin`) and directly runs the downstream publishing jobs:
     - `publish-image` (`.github/workflows/_docker-build.yml`): builds and pushes multi-arch (`linux/amd64`, `linux/arm64`) distroless images to `ghcr.io/querylane/querylane:<version>` and `latest`, injecting `ARG VERSION=<version>` into `-X main.version`.
     - `publish-binaries`: checks out `vX.Y.Z` and runs GoReleaser, build provenance attestation, and the Homebrew tap update.

> Why `publish-image` and `publish-binaries` are chained directly inside `release.yml` instead of triggered by a tag push: tags pushed with the default `GITHUB_TOKEN` do not trigger other GitHub Actions workflows.

## Native binaries, Linux packages, and Homebrew

The `publish-binaries` job in `.github/workflows/release.yml` uses `.goreleaser.yaml` (GoReleaser `v2.20.4`):

1. **Embedded frontend build**: refuses to build if local `frontend/.env*` files exist, runs `bun install --frozen-lockfile --ignore-scripts && bun run build`, and copies `frontend/dist` to `backend/frontend/dist`.
2. **Cross-compiled CGO-free binaries**: builds `querylane` with `-tags embed_frontend -trimpath` and `-ldflags "-s -w -X main.version={{ .Version }}"` for:
   - `darwin/arm64`, `darwin/amd64`
   - `linux/arm64`, `linux/amd64`
   At startup, `backend/main.go` propagates `main.version` into `console.Version`, so `querylane --version` and `ConsoleService.GetConsoleConfig` report the same release version.
3. **Artifacts uploaded to the GitHub Release (`vX.Y.Z`)**:
   - `.tar.gz` archives (`querylane_<version>_<os>_<arch>.tar.gz`) containing `querylane`, `LICENSE`, and `README.md`
   - `.deb` and `.rpm` packages built with nFPM and `packaging/linux/*` (`/usr/bin/querylane`, hardened `systemd` unit `/usr/lib/systemd/system/querylane.service`, `/etc/querylane/querylane.yaml`, and postinstall generation of `/etc/querylane/querylane.env` with `QUERYLANE_INSTANCE_SECRET_KEY`)
   - `checksums.txt` (SHA256)
   - Archive SBOMs generated with Syft
4. **Build provenance attestation**: `actions/attest-build-provenance` reads `dist/checksums.txt` (`subject-checksums`) and signs provenance attestations for each listed release archive and Linux package (verifiable against downloaded archives or `.deb`/`.rpm` packages via `gh attestation verify <archive-or-package> --repo querylane/querylane`, rather than against `checksums.txt` itself).
5. **Homebrew tap update**: `.github/scripts/render-homebrew-formula.sh` renders `Formula/querylane.rb` from `<version>` and `dist/checksums.txt` (with `on_macos`/`on_linux` ARM/Intel blocks, `service do`, `caveats`, and `test do`) and pushes it to `querylane/homebrew-tap` using `secrets.HOMEBREW_TAP_TOKEN`.

## Pre-merge verification

- `.github/workflows/cli-ci.yml` runs on pull requests affecting CLI, frontend, packaging, or release files:
  - Validates `.goreleaser.yaml` via `goreleaser check`
  - Lints `.github/scripts/render-homebrew-formula.sh` and `packaging/linux/*.sh` with `shellcheck`
  - Tests `.github/scripts/render-homebrew-formula.sh` via `bun test scripts/render-homebrew-formula.test.ts` (including Ruby syntax checking with `ruby -c`)
  - Tests `scripts/smoke-cli.py` via `python3 scripts/smoke-cli.test.py -v`
  - Builds a standalone `querylane` binary with embedded UI and runs `scripts/smoke-cli.py` (`--version`, `--help`, invalid flags, occupied-port non-zero exit, embedded UI assets, SPA deep links, onboarding RPC, and graceful `SIGTERM` shutdown)
- Locally, run `task cli:test` to execute the same packaging tests and standalone CLI smoke verification, or `task cli:snapshot` (`goreleaser release --snapshot --clean`) for a local release dry run.

## What is and is not published

1. `release.yml` creates git tags (`vX.Y.Z`), GitHub Releases with native binaries/packages/checksums/SBOMs/attestations, GHCR Docker images, and updates `querylane/homebrew-tap`.
2. The Helm chart (`deploy/helm/querylane`) is packaged and published to `oci://ghcr.io/querylane/charts/querylane` via `.github/workflows/helm.yml` when chart version bumps land.
3. `release.yml` does not publish npm packages and does not deploy to Vercel.

## Version source of truth

The release version is tracked in:

1. `frontend/package.json`
2. `frontend/CHANGELOG.md`
3. git tags (`vX.Y.Z`)
