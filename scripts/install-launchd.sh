#!/bin/sh
# Installiert/aktualisiert den stuendlichen launchd-Job fuer scripts/school-feed.js.
# Erneut ausfuehren, nachdem sich api/calendar.js oder scripts/school-feed.js geaendert hat.
# Deinstallieren: sh scripts/install-launchd.sh --uninstall
set -eu

LABEL="local.ical-merge.school-feed"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$HOME/Library/Application Support/ical-merge"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/ical-merge.log"
NODE="${NODE:-$(command -v node)}"

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true

if [ "${1:-}" = "--uninstall" ]; then
  rm -f "$PLIST"
  rm -rf "$DEST"
  echo "Deinstalliert."
  exit 0
fi

mkdir -p "$DEST/api" "$DEST/scripts" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cp "$REPO/api/calendar.js" "$DEST/api/calendar.js"
cp "$REPO/scripts/school-feed.js" "$DEST/scripts/school-feed.js"

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$DEST/scripts/school-feed.js</string>
  </array>
  <key>WorkingDirectory</key><string>$DEST</string>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$(dirname "$NODE"):/usr/bin:/bin</string></dict>
  <key>StartInterval</key><integer>3600</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
EOF

launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Installiert: $LABEL (stuendlich, Log: $LOG)"
