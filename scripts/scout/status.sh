#!/bin/bash
# Shows whether the weekly scout-races run is installed and how the last run
# went (npm run scout:status).
set -uo pipefail

LABEL="com.dondeteveo.scout-races"
SCOUT_HOME="$HOME/.dondeteveo-scout"
REPO="josescgar/dondeteveo"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Schedule"
if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
  echo "  installed: Mondays at 07:17 local time ($LABEL)"
  launchctl print "gui/$(id -u)/$LABEL" | grep -E '^\s*(state|last exit code|runs) =' | sed 's/^\s*/  /'
else
  echo "  not installed (npm run scout:install)"
fi

echo
echo "Installed scripts"
if [[ -f "$SCOUT_HOME/bin/current/SOURCE" ]]; then
  echo "  from: $(cat "$SCOUT_HOME/bin/current/SOURCE")"
  stale=""
  for file in "$SCOUT_HOME"/bin/current/*; do
    name="${file##*/}"
    case "$name" in package.json | SOURCE) continue ;; esac
    if ! cmp -s "$file" "$SCRIPT_DIR/$name"; then stale="$stale $name"; fi
  done
  if [[ -n "$stale" ]]; then
    echo "  warning: differ from this checkout ($(git -C "$SCRIPT_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null)):$stale"
    echo "  if this checkout is an up-to-date main, run npm run scout:install"
  else
    echo "  same as this checkout"
  fi
else
  echo "  none (npm run scout:install)"
fi

echo
echo "Last run"
shopt -s nullglob
reports=("$SCOUT_HOME"/reports/2*)
shopt -u nullglob
latest=""
if ((${#reports[@]} > 0)); then latest="${reports[${#reports[@]} - 1]}"; fi
if [[ -z "$latest" ]]; then
  echo "  none yet"
else
  run_id="${latest##*/}"
  echo "  run:  $run_id"
  echo "  log:  $SCOUT_HOME/logs/$run_id.log"
  if [[ -f "$latest/assessment.json" ]]; then
    jq -r '"  healthy: \(.healthy)",
      (.reasons[] | "  - \(.)"),
      (if .stats then "  races checked: \(.stats.racesChecked), edition PRs: \(.stats.editionPrs), issues: \(.stats.issues), comments: \(.stats.comments), watchlist PR: \(.stats.watchlistPr)" else empty end),
      "  estimated usage: $\(.costUsd // "unknown")"' "$latest/assessment.json"
    echo
    echo "Summary"
    sed 's/^/  /' "$latest/summary.txt"
  else
    echo "  still running or stopped early; see the log"
  fi
fi
if [[ -s "$SCOUT_HOME/logs/launcher.log" ]]; then
  echo
  echo "Launcher log (last lines)"
  tail -n 5 "$SCOUT_HOME/logs/launcher.log" | sed 's/^/  /'
fi

echo
echo "On GitHub"
if gh auth status >/dev/null 2>&1; then
  echo "  open scout PRs:"
  gh pr list --repo "$REPO" --author "@me" --state open --json number,title,headRefName \
    --jq '.[] | select(.headRefName | test("^(feature|fix)/scout-|^chore/scout-watchlist-")) | "    #\(.number) \(.title)"'
  echo "  open attention issues:"
  gh issue list --repo "$REPO" --state open --search 'in:title "Scout run needs attention"' --json number,title \
    --jq '.[] | "    #\(.number) \(.title)"'
else
  echo "  gh is not logged in"
fi
