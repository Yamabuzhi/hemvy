#!/bin/bash
# Removes Hemvy:  sudo bash uninstall.sh        Also removes your settings and backups:  sudo bash uninstall.sh --settings
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run it as: sudo bash uninstall.sh" >&2; exit 1; }
systemctl disable --now hemvy 2>/dev/null || true
rm -f /etc/systemd/system/hemvy.service /usr/local/bin/hemvy
rm -rf /opt/hemvy /opt/hemvy.old
systemctl daemon-reload
if [ "${1:-}" = --settings ]; then
  rm -rf /var/lib/hemvy /var/backups/hemvy
  userdel hemvy 2>/dev/null || true
  echo "Hemvy and all its settings are removed. Also remove the API key in Homey."
else
  echo "Hemvy is removed. Your settings are still in /var/lib/hemvy"
fi
