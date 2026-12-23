#!/bin/bash
# Alerts for scout-races runs, sourced by the launcher and the runner from
# their installed copies (never from the clone).
#
# report_problem <run id> <reason>...: opens the "Scout run needs attention"
# issue, or comments on the open one, with the owner's gh login, and shows a
# notification. Reasons must be fixed strings and numbers only: they go into
# a public issue.

SCOUT_REPO="josescgar/dondeteveo"
ATTENTION_TITLE="Scout run needs attention"

notify() {
  /usr/bin/osascript -e "display notification \"$1\" with title \"Scout races\"" >/dev/null 2>&1 || true
}

report_problem() {
  local run_id="$1" body existing
  shift
  if (($# == 0)); then set -- "The run failed without a reason."; fi
  body=$(
    echo "The scout-races run \`$run_id\` on the owner's Mac needs attention."
    echo
    for reason in "$@"; do echo "- $reason"; done
    echo
    echo "Local logs: \`~/.dondeteveo-scout/logs/\`. Check with \`npm run scout:status\`; pause with \`npm run scout:uninstall\`."
  )
  if env -u GH_TOKEN -u GH_CONFIG_DIR gh auth status >/dev/null 2>&1; then
    existing=$(env -u GH_TOKEN -u GH_CONFIG_DIR gh issue list --repo "$SCOUT_REPO" --state open --author "@me" \
      --search "in:title \"$ATTENTION_TITLE\"" --json number,title \
      --jq "map(select(.title == \"$ATTENTION_TITLE\")) | first | .number // empty" 2>/dev/null || true)
    if [[ -n "$existing" ]]; then
      env -u GH_TOKEN -u GH_CONFIG_DIR gh issue comment "$existing" --repo "$SCOUT_REPO" --body "$body" >/dev/null || true
    else
      env -u GH_TOKEN -u GH_CONFIG_DIR gh issue create --repo "$SCOUT_REPO" --title "$ATTENTION_TITLE" \
        --label "type/chore" --label "area/workflow" --label "priority/p1" --body "$body" >/dev/null || true
    fi
  fi
  printf 'Needs attention:\n'
  printf -- '- %s\n' "$@"
  notify "The scout run needs attention. Run: npm run scout:status"
}
