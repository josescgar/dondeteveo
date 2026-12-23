#!/bin/bash
# Entry point of scheduled and manual scout-races runs. `npm run scout:install`
# copies it to ~/.dondeteveo-scout/bin/scout-races; launchd starts it weekly.
#
# It re-clones the repository from main (so nothing a previous run left in the
# clone survives) and starts the runner installed in bin/current. The runner,
# guard, checks and settings that run outside the sandbox come only from
# `npm run scout:install`, never from the clone: a change merged to main runs
# outside the sandbox only after the owner installs it again.
#
# SCOUT_REF=<branch> clones that branch instead of main, to try a change to
# the skill before it is merged.
#
# Usage: scout-races [--scheduled] [--races a,b] [--max-prs n] [--max-issues n]
#                    [--discovery on|dry-run|off] [--dry-run]
set -euo pipefail

SCOUT_HOME="${SCOUT_HOME:-$HOME/.dondeteveo-scout}"
BIN="$SCOUT_HOME/bin/current"
REPO_URL="https://github.com/josescgar/dondeteveo.git"
LOCK_DIR="$SCOUT_HOME/lock"
LAUNCHER_LOG="$SCOUT_HOME/logs/launcher.log"
REF="${SCOUT_REF:-main}"
if [[ ! "$REF" =~ ^[A-Za-z0-9._/-]+$ ]]; then
  echo "SCOUT_REF must be a branch name" >&2
  exit 2
fi

if [[ ! -f "$SCOUT_HOME/env" || ! -f "$BIN/run-scout.sh" ]]; then
  echo "scout-races is not installed: run npm run scout:install" >&2
  exit 1
fi
# shellcheck source=/dev/null
source "$SCOUT_HOME/env"
# shellcheck source=report.sh
source "$BIN/report.sh"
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
  echo "scout-races launcher failed at line $1" >>"$LAUNCHER_LOG"
  report_problem "launcher-$(date +%Y%m%d-%H%M%S)" \
    "The scout run could not start: refreshing the clone from \`$REF\` failed (see \`logs/launcher.log\`)."
}
trap 'on_error $LINENO' ERR

{
  echo "== $(date '+%Y-%m-%d %H:%M:%S') launcher: refreshing the clone from $REF"
  rm -rf "$SCOUT_HOME/repo"
  # After waking from sleep the network can take a minute to come back.
  for attempt in 1 2 3 4; do
    if git clone --quiet --branch "$REF" "$REPO_URL" "$SCOUT_HOME/repo"; then break; fi
    rm -rf "$SCOUT_HOME/repo"
    if ((attempt == 4)); then false; fi
    sleep 60
  done
  for file in "$BIN"/*; do
    name="${file##*/}"
    case "$name" in package.json | SOURCE) continue ;; esac
    if ! cmp -s "$file" "$SCOUT_HOME/repo/scripts/scout/$name"; then
      echo "warning: the installed $name differs from $REF; run npm run scout:install from an up-to-date $REF checkout"
    fi
  done
} >>"$LAUNCHER_LOG" 2>&1

trap - ERR
status=0
bash "$BIN/run-scout.sh" "$@" || status=$?
exit "$status"
