#!/bin/sh
set -e

if [ -d /run/systemd/system ]; then
	systemctl daemon-reload >/dev/null 2>&1 || true
fi

# Data in /var/lib/querylane and the key in /etc/querylane/querylane.env are
# kept on purpose; delete them by hand to wipe Querylane completely.
