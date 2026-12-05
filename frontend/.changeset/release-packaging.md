---
"@querylane/frontend": minor
---

Ship Querylane as native packages: release binaries for Linux and macOS (amd64, arm64), `.deb` and `.rpm` packages with a hardened systemd unit, and a Homebrew formula (`brew install querylane/tap/querylane`, with `brew services`). Downloads carry checksums, SBOMs and GitHub build attestations. The binary now listens on `127.0.0.1` by default (the container image still listens on all interfaces), `querylane --version` reports the release version, and embedded-PostgreSQL installs generate their instance secret key on first start, so passwords entered in the UI can be saved without manual setup. The setup wizard only offers embedded PostgreSQL where it can run, so the container image no longer shows an option that fails. The quick start and the Helm chart's evaluation database now use PostgreSQL 18; the runtime image moves to Debian 13 distroless.
