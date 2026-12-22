#!/bin/bash
# Shows whether the weekly scout-races run is installed and how the last run
# went (npm run scout:status).
set -uo pipefail

LABEL="com.dondeteveo.scout-races"
SCOUT_HOME="$HOME/.dondeteveo-scout"
REPO="josescgar/dondeteveo"

echo "Schedule"
if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
  echo "  installed: Mondays at 07:17 local time ($LABEL)"
  launchctl print "gui/$(id -u)/$LABEL" | grep -E '^\s*(state|last exit code|runs) =' | sed 's/^\s*/  /'
else
  echo "  not installed (npm run scout:install)"
fi

echo
echo "Last run"
shopt -s nullglob
runs=("$SCOUT_HOME"/runs/2*)
shopt -u nullglob
latest=""
if ((${#runs[@]} > 0)); then latest="${runs[${#runs[@]} - 1]}"; fi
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
