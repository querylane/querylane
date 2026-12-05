#!/bin/sh
set -e

# Stop the service only on full removal, not on upgrade.
# deb passes "remove"/"purge"; rpm passes 0 when the last version goes away.
case "$1" in
remove | purge | 0)
	if [ -d /run/systemd/system ]; then
		systemctl disable --now querylane >/dev/null 2>&1 || true
	fi
	;;
esac
