#!/bin/bash
# Removes the weekly scout-races run from this Mac (npm run scout:uninstall).
# Keeps ~/.dondeteveo-scout (logs and past runs) unless --purge is given.
set -euo pipefail

LABEL="com.dondeteveo.scout-races"
SCOUT_HOME="$HOME/.dondeteveo-scout"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
rm -f "$PLIST"
echo "Removed the weekly scout-races schedule."

if [[ "${1:-}" == "--purge" ]]; then
  chmod -R u+w "$SCOUT_HOME" 2>/dev/null || true
  rm -rf "$SCOUT_HOME"
  echo "Deleted $SCOUT_HOME."
else
  echo "Logs and past runs are kept in $SCOUT_HOME (delete them with: npm run scout:uninstall -- --purge)."
fi
