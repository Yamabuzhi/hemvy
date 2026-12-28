#!/bin/bash
# Installs or updates Hemvy on Raspberry Pi OS, Debian or Ubuntu:  sudo ./install.sh
# Your settings in /var/lib/hemvy are kept, and copied to /var/backups/hemvy before every update.
set -euo pipefail
R="${HEMVY_ROOT:-}"                       # only for tests: installs into a folder and starts nothing
PORT="${HEMVY_PORT:-8420}"
HERE="$(cd "$(dirname "$0")" && pwd)"
say() { printf '%s\n' "$@"; }
stop() { say "Stopped: $*" >&2; exit 1; }

[[ "$PORT" =~ ^[0-9]{4,5}$ ]] && [ "$PORT" -le 65535 ] || stop "HEMVY_PORT must be a number from 1000 to 65535."
[ -f "$HERE/hemvy/server.py" ] || stop "run this from the unpacked Hemvy folder."
command -v python3 >/dev/null || stop "Python 3 is missing. Run: sudo apt install python3"
python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))' || stop "Python 3.9 or newer is needed."
if [ -z "$R" ]; then
  [ "$(id -u)" = 0 ] || stop "run it as: sudo bash install.sh"
  command -v systemctl >/dev/null || stop "this computer does not use systemd."
  id hemvy >/dev/null 2>&1 || useradd --system --user-group --home-dir /var/lib/hemvy --shell /usr/sbin/nologin hemvy
fi

install -d -m 755 "$R/opt" "$R/usr/local/bin" "$R/etc/systemd/system"
if [ -z "$R" ] && [ -f /var/lib/hemvy/config.json ]; then
  install -d -m 700 /var/backups/hemvy
  tar -C /var/lib -czf "/var/backups/hemvy/settings-$(date +%Y%m%d-%H%M%S).tgz" hemvy
  ls -1t /var/backups/hemvy/settings-*.tgz | tail -n +11 | xargs -r rm --
  say "Your settings are copied to /var/backups/hemvy"
fi

# the new program is put in place in one step; the old one is kept as /opt/hemvy.old
rm -rf "$R/opt/hemvy.new"
install -d -m 755 "$R/opt/hemvy.new/hemvy/web/lib"
install -m 644 "$HERE"/hemvy/*.py "$R/opt/hemvy.new/hemvy/"
install -m 644 "$HERE"/hemvy/web/*.* "$R/opt/hemvy.new/hemvy/web/"
install -m 644 "$HERE"/hemvy/web/lib/* "$R/opt/hemvy.new/hemvy/web/lib/"
rm -rf "$R/opt/hemvy.old"
[ ! -d "$R/opt/hemvy" ] || mv "$R/opt/hemvy" "$R/opt/hemvy.old"
mv "$R/opt/hemvy.new" "$R/opt/hemvy"

cat > "$R/etc/systemd/system/hemvy.service" <<EOF
[Unit]
Description=Hemvy home dashboard
After=network-online.target
Wants=network-online.target

[Service]
User=hemvy
Group=hemvy
WorkingDirectory=/opt/hemvy
Environment=HEMVY_DATA=/var/lib/hemvy HEMVY_PORT=$PORT PYTHONDONTWRITEBYTECODE=1
ExecStart=/usr/bin/python3 -m hemvy
Restart=always
RestartSec=5
StateDirectory=hemvy
StateDirectoryMode=0700
UMask=0077
MemoryMax=300M
NoNewPrivileges=true
CapabilityBoundingSet=
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectClock=true
ProtectControlGroups=true
ProtectKernelLogs=true
ProtectKernelModules=true
ProtectKernelTunables=true
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictNamespaces=true
RestrictRealtime=true
RestrictSUIDSGID=true
LockPersonality=true
MemoryDenyWriteExecute=true
SystemCallArchitectures=native
SystemCallFilter=@system-service

[Install]
WantedBy=multi-user.target
EOF

cat > "$R/usr/local/bin/hemvy" <<'EOF'
#!/bin/bash
# hemvy code | status | log | backup | reset-password
set -euo pipefail
[ "$(id -u)" = 0 ] || exec sudo "$0" "$@"
run() { (cd /opt/hemvy && runuser -u hemvy -- env HEMVY_DATA=/var/lib/hemvy PYTHONDONTWRITEBYTECODE=1 python3 -m hemvy "$@"); }
case "${1:-}" in
  code) run --code ;;
  status) systemctl --no-pager status hemvy ;;
  log) journalctl -u hemvy -n 50 --no-pager ;;
  backup) install -d -m 700 /var/backups/hemvy; f="/var/backups/hemvy/settings-$(date +%Y%m%d-%H%M%S).tgz"; tar -C /var/lib -czf "$f" hemvy; echo "$f" ;;
  reset-password) systemctl stop hemvy; run --reset-password; systemctl start hemvy ;;
  *) echo "Usage: hemvy code | status | log | backup | reset-password"; exit 2 ;;
esac
EOF
chmod 644 "$R/etc/systemd/system/hemvy.service"; chmod 755 "$R/usr/local/bin/hemvy"
[ -z "$R" ] || { say "Installed into $R"; exit 0; }

systemctl daemon-reload
systemctl enable -q hemvy
systemctl restart hemvy
for _ in $(seq 20); do sleep 1; python3 - "$PORT" <<'EOF' && ok=1 && break || ok=
import sys, urllib.request
try: urllib.request.urlopen(f'http://127.0.0.1:{sys.argv[1]}/api/hello', timeout=2).read()
except Exception: sys.exit(1)
EOF
done
if [ -z "${ok:-}" ]; then
  journalctl -u hemvy -n 15 --no-pager >&2 || true
  if [ -d /opt/hemvy.old ]; then rm -rf /opt/hemvy; mv /opt/hemvy.old /opt/hemvy; systemctl restart hemvy; stop "the new version did not start, so the old one is back."; fi
  stop "Hemvy did not start. The lines above say why."
fi
ip="$(hostname -I | awk '{print $1}')"
say "" "Hemvy is running. Open this on a phone, tablet or computer at home:" "  http://$ip:$PORT" ""
say "Start code: $(/usr/local/bin/hemvy code)"
