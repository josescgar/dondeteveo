#!/bin/bash
# One scout-races run on this Mac, with the logged-in Claude subscription and
# the owner's gh login. Started by the launcher (scripts/scout/launcher.sh)
# from its installed copy in ~/.dondeteveo-scout/bin/current, never from the
# clone.
#
# Usage: run-scout.sh [--scheduled] [--races a,b] [--max-prs n] [--max-issues n]
#                     [--discovery on|dry-run|off] [--dry-run]
set -uo pipefail

SCOUT_HOME="${SCOUT_HOME:-$HOME/.dondeteveo-scout}"
CLONE="$SCOUT_HOME/repo"
BIN="$SCOUT_HOME/bin/current"
MAX_SECONDS=$((4 * 60 * 60))

# shellcheck source=/dev/null
source "$SCOUT_HOME/env"
# shellcheck source=report.sh
source "$BIN/report.sh"

# --- Arguments ---------------------------------------------------------------
scheduled=false
races=""
max_prs=5
max_issues=5
discovery=""
dry_run=false
while (($# > 0)); do
  case "$1" in
    --scheduled) scheduled=true ;;
    --races) races="${2:-}"; shift ;;
    --max-prs) max_prs="${2:-}"; shift ;;
    --max-issues) max_issues="${2:-}"; shift ;;
    --discovery) discovery="${2:-}"; shift ;;
    --dry-run) dry_run=true ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done
[[ -z "$races" || "$races" =~ ^[a-z0-9-]+(,[a-z0-9-]+)*$ ]] || { echo "--races must be comma-separated slugs" >&2; exit 2; }
[[ "$max_prs" =~ ^([0-9]|10)$ ]] || { echo "--max-prs must be 0-10" >&2; exit 2; }
[[ "$max_issues" =~ ^([0-9]|10)$ ]] || { echo "--max-issues must be 0-10" >&2; exit 2; }
[[ -z "$discovery" || "$discovery" =~ ^(on|dry-run|off)$ ]] || { echo "--discovery must be on, dry-run or off" >&2; exit 2; }

skill_args="--max-prs $max_prs --max-issues $max_issues"
[[ -n "$races" ]] && skill_args="$skill_args --races $races"
[[ -n "$discovery" ]] && skill_args="$skill_args --discovery $discovery"
[[ "$dry_run" == "true" ]] && skill_args="$skill_args --dry-run"

# --- Folders and log ---------------------------------------------------------
# RUN_DIR is the sandboxed run's scratch folder. REPORT_DIR holds what this
# runner writes and reads outside the sandbox; the sandbox cannot write there,
# so nothing the run leaves behind (a symlink, say) can redirect those writes.
run_id=$(date +%Y%m%d-%H%M%S)
RUN_DIR="$SCOUT_HOME/runs/$run_id"
REPORT_DIR="$SCOUT_HOME/reports/$run_id"
LOG="$SCOUT_HOME/logs/$run_id.log"
mkdir -p "$SCOUT_HOME/runs" "$SCOUT_HOME/reports" "$SCOUT_HOME/logs"
if ! mkdir "$RUN_DIR" || ! mkdir "$REPORT_DIR"; then
  report_problem "$run_id" "The run folders already existed; the run did not start."
  exit 1
fi
exec > >(tee -a "$LOG") 2>&1
echo "== $(date '+%Y-%m-%d %H:%M:%S') scout-races run $run_id ($([[ $scheduled == true ]] && echo scheduled || echo manual)): $skill_args"

# Keep the Mac awake (on power) until this run ends.
/usr/bin/caffeinate -i -s -w $$ &

# --- Preflight: subscription login and gh login ------------------------------
# Never fall back to API billing: only the logged-in subscription may be used.
unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL \
  CLAUDE_CODE_USE_BEDROCK CLAUDE_CODE_USE_VERTEX CLAUDE_CODE_USE_FOUNDRY

if ! claude auth status 2>/dev/null | jq -e '.loggedIn == true and .authMethod == "claude.ai"' >/dev/null; then
  report_problem "$run_id" "Claude Code is not logged in with the Claude subscription on this Mac (run \`claude auth login\`)."
  exit 1
fi
if ! gh auth status >/dev/null 2>&1; then
  report_problem "$run_id" "gh is not logged in on this Mac (run \`gh auth login\`)."
  exit 1
fi

# --- Dependencies: outside the sandbox, before the token is exported ---------
# --ignore-scripts: no package script from the clone runs outside the sandbox.
# A cache of its own, which the sandbox cannot write.
export ASTRO_TELEMETRY_DISABLED=1
export npm_config_userconfig="$SCOUT_HOME/npmrc"
if ! npm_config_cache="$SCOUT_HOME/npm-cache-trusted" \
  npm --prefix "$CLONE" ci --ignore-scripts --no-audit --no-fund >"$REPORT_DIR/npm-ci.log" 2>&1; then
  report_problem "$run_id" "\`npm ci\` failed in the scout clone."
  exit 1
fi

# --- Environment of the sandboxed run ----------------------------------------
export SCOUT_HOME RUN_DIR
export REPO_ROOT="$CLONE"
export npm_config_cache="$SCOUT_HOME/npm-cache"
GH_TOKEN="$(gh auth token)"
export GH_TOKEN
export GH_CONFIG_DIR="$SCOUT_HOME/gh"
export GH_PROMPT_DISABLED=1
export GIT_CONFIG_GLOBAL="$SCOUT_HOME/gitconfig"
export GIT_TERMINAL_PROMPT=0
export XDG_CONFIG_HOME="$SCOUT_HOME/xdg"
export NODE_USE_ENV_PROXY=1

started=$(date -u +%Y-%m-%dT%H:%M:%SZ)
prompt="You are running the scout-races skill unattended on the owner's Mac, scheduled by launchd.

Read .claude/skills/scout-races/SKILL.md and follow it exactly, including its \"Scheduled local runs\" section, with these arguments:

$skill_args

REPO_ROOT is the current directory ($CLONE), also exported as \$REPO_ROOT.
RUN_DIR is $RUN_DIR (it exists and is empty), also exported as \$RUN_DIR.
Finish with the result object described in \"Scheduled local runs\"."

# --- Run Claude Code, with a watchdog ----------------------------------------
cd "$CLONE" || exit 1
claude -p "$prompt" \
  --settings "$BIN/settings.json" \
  --setting-sources project \
  --strict-mcp-config \
  --permission-mode dontAsk \
  --add-dir "$RUN_DIR" \
  --output-format json \
  --json-schema "$(cat "$BIN/result.schema.json")" \
  </dev/null >"$REPORT_DIR/claude-output.json" 2>"$REPORT_DIR/claude-stderr.log" &
claude_pid=$!
(sleep "$MAX_SECONDS" && kill "$claude_pid" 2>/dev/null) &
watchdog_pid=$!
wait "$claude_pid"
claude_exit=$?
kill "$watchdog_pid" 2>/dev/null
wait "$watchdog_pid" 2>/dev/null
echo "Claude Code exited with $claude_exit"
cd "$SCOUT_HOME" || exit 1

# --- Count what was opened, from GitHub (not from the agent's claims) --------
edition_prs=unknown
watchlist_prs=unknown
issues=unknown
if prs_json=$(gh pr list --repo "$SCOUT_REPO" --author "@me" --state all --search "created:>=$started" --limit 100 --json headRefName 2>/dev/null) &&
  issues_json=$(gh issue list --repo "$SCOUT_REPO" --author "@me" --state all --search "created:>=$started" --limit 100 --json title 2>/dev/null); then
  edition_prs=$(jq '[.[] | select(.headRefName | test("^(feature|fix)/scout-"))] | length' <<<"$prs_json")
  watchlist_prs=$(jq '[.[] | select(.headRefName | startswith("chore/scout-watchlist-"))] | length' <<<"$prs_json")
  issues=$(jq '[.[] | select(.title | test("^(Supply route file for |Add cheer points for |Add race data for |Check .+ \\(.+\\)$)"))] | length' <<<"$issues_json")
fi
# Back to the owner's own gh login for reporting.
unset GH_TOKEN GH_CONFIG_DIR

assessment=$(node "$BIN/check-run.ts" \
  --output "$REPORT_DIR/claude-output.json" --exit "$claude_exit" \
  --scheduled "$scheduled" --dry-run "$dry_run" \
  --max-prs "$max_prs" --max-issues "$max_issues" \
  --edition-prs "$edition_prs" --watchlist-prs "$watchlist_prs" --issues "$issues" 2>>"$LOG")
if ! jq -e '(.healthy | type == "boolean") and (.reasons | type == "array")' >/dev/null 2>&1 <<<"$assessment"; then
  report_problem "$run_id" "The run check (check-run.ts) did not produce an assessment."
  exit 1
fi
echo "$assessment" >"$REPORT_DIR/assessment.json"
jq -r '.summary // ""' <<<"$assessment" >"$REPORT_DIR/summary.txt"

echo "---- run summary ----"
cat "$REPORT_DIR/summary.txt"
echo "---------------------"
echo "Opened (from GitHub): $edition_prs edition PRs, $watchlist_prs watchlist PRs, $issues issues."
echo "Estimated cost (subscription usage, not billed): \$$(jq -r '.costUsd // "unknown"' <<<"$assessment")"

# --- Keep eight weeks of runs, reports and logs ------------------------------
find "$SCOUT_HOME/runs" "$SCOUT_HOME/reports" -mindepth 1 -maxdepth 1 -type d -mtime +56 -exec rm -rf {} + 2>/dev/null
find "$SCOUT_HOME/logs" -mindepth 1 -maxdepth 1 -type f -name '2*.log' -mtime +56 -delete 2>/dev/null

if [[ "$(jq -r '.healthy' <<<"$assessment")" != "true" ]]; then
  reasons=()
  while IFS= read -r reason; do reasons+=("$reason"); done < <(jq -r '.reasons[]' <<<"$assessment")
  if ((${#reasons[@]} == 0)); then reasons=("The run check marked the run unhealthy without a reason."); fi
  report_problem "$run_id" "${reasons[@]}"
  exit 1
fi

notify "Scout run done: $edition_prs edition PRs, $issues issues to review."
echo "== $(date '+%Y-%m-%d %H:%M:%S') scout-races run $run_id finished"
exit 0
