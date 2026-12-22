#!/bin/bash
# Entry point of scheduled and manual scout-races runs. `npm run scout:install`
# copies it to ~/.dondeteveo-scout/bin/scout-races; launchd starts it weekly.
#
# It re-clones the repository from main (so nothing a previous run left in the
# clone survives), copies the runner, guard, checks and settings out of the
# clone into bin/current (which the sandboxed run cannot write), and starts
# that copy of the runner.
#
# SCOUT_REF=<branch> clones that branch instead of main, to try a change to
# the scout scripts or skill before it is merged.
#
# Usage: scout-races [--scheduled] [--races a,b] [--max-prs n] [--max-issues n]
#                    [--discovery on|dry-run|off] [--dry-run]
set -euo pipefail

SCOUT_HOME="${SCOUT_HOME:-$HOME/.dondeteveo-scout}"
REPO_URL="https://github.com/josescgar/dondeteveo.git"
LOCK_DIR="$SCOUT_HOME/lock"
REF="${SCOUT_REF:-main}"
if [[ ! "$REF" =~ ^[A-Za-z0-9._/-]+$ ]]; then
  echo "SCOUT_REF must be a branch name" >&2
  exit 2
fi

# shellcheck disable=SC2329 # called from the ERR trap
notify() {
  /usr/bin/osascript -e "display notification \"$1\" with title \"Scout races\"" >/dev/null 2>&1 || true
}

if [[ ! -f "$SCOUT_HOME/env" ]]; then
  echo "scout-races is not installed: run npm run scout:install" >&2
  exit 1
fi
# shellcheck source=/dev/null
source "$SCOUT_HOME/env"
mkdir -p "$SCOUT_HOME/logs"

if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  pid=$(cat "$LOCK_DIR/pid" 2>/dev/null || echo "")
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    echo "A scout run is already in progress (pid $pid)." >&2
    exit 0
  fi
  rm -rf "$LOCK_DIR"
  mkdir "$LOCK_DIR"
fi
echo $$ >"$LOCK_DIR/pid"
trap 'rm -rf "$LOCK_DIR"' EXIT

# shellcheck disable=SC2329 # called from the ERR trap
on_error() {
  echo "scout-races launcher failed at line $1" >&2
  notify "The scout run could not start. See ~/.dondeteveo-scout/logs/launcher.log"
}
trap 'on_error $LINENO' ERR

{
  echo "== $(date '+%Y-%m-%d %H:%M:%S') launcher: refreshing the clone from $REF"
  rm -rf "$SCOUT_HOME/repo"
  git clone --quiet --branch "$REF" "$REPO_URL" "$SCOUT_HOME/repo"
  chmod -R u+w "$SCOUT_HOME/bin/current" 2>/dev/null || true
  rm -rf "$SCOUT_HOME/bin/current"
  mkdir -p "$SCOUT_HOME/bin/current"
  for file in run-scout.sh guard.ts check-run.ts settings.json result.schema.json; do
    cp "$SCOUT_HOME/repo/scripts/scout/$file" "$SCOUT_HOME/bin/current/$file"
  done
  echo '{ "type": "module" }' >"$SCOUT_HOME/bin/current/package.json"
  chmod -R a-w "$SCOUT_HOME/bin/current"
} >>"$SCOUT_HOME/logs/launcher.log" 2>&1

trap - ERR
status=0
bash "$SCOUT_HOME/bin/current/run-scout.sh" "$@" || status=$?
chmod -R u+w "$SCOUT_HOME/bin/current"
exit "$status"
