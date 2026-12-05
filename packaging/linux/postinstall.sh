#!/bin/sh
set -e

chown -R querylane:querylane /var/lib/querylane /etc/querylane
chmod 0750 /var/lib/querylane /etc/querylane

# Generate the key that encrypts instance passwords entered in the UI, once.
# Keep it: losing it makes stored passwords unreadable.
env_file=/etc/querylane/querylane.env
if [ ! -e "$env_file" ]; then
	umask 077
	key=$(head -c 32 /dev/urandom | base64 | tr -d '\n')
	printf '# Encrypts instance passwords stored by Querylane. Back it up; never change it.\nQUERYLANE_INSTANCE_SECRET_KEY=%s\n' "$key" >"$env_file"
	chown querylane:querylane "$env_file"
	chmod 0600 "$env_file"
fi

if [ -d /run/systemd/system ]; then
	systemctl daemon-reload >/dev/null 2>&1 || true
	# Upgrades restart a running service; fresh installs are left to the operator.
	if systemctl is-active --quiet querylane; then
		systemctl restart querylane || true
	fi
fi

cat <<'EOF'

Querylane is installed.

  Start it:  sudo systemctl enable --now querylane
  Open:      http://localhost:8080 (the setup wizard runs on first start)
  Config:    /etc/querylane/querylane.yaml
  Logs:      journalctl -u querylane

Querylane listens on 127.0.0.1 and has no built-in authentication.

EOF
