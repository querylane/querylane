#!/bin/sh
set -e

# Dedicated system account; its home holds embedded PostgreSQL data.
if ! getent group querylane >/dev/null 2>&1; then
	groupadd --system querylane
fi

if ! getent passwd querylane >/dev/null 2>&1; then
	useradd --system --gid querylane --home-dir /var/lib/querylane \
		--no-create-home --shell /usr/sbin/nologin \
		--comment "Querylane" querylane
fi
