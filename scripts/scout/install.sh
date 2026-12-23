#!/bin/bash
# Installs the weekly scout-races run on this Mac (npm run scout:install).
# Safe to run again: it rewrites the scout folder's config, reinstalls the
# scripts that run outside the sandbox from this checkout, and reloads the job.
set -euo pipefail

LABEL="com.dondeteveo.scout-races"
SCOUT_HOME="$HOME/.dondeteveo-scout"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Mondays at 07:17 local time (launchd Weekday: 0 or 7 is Sunday, 1 is Monday).
WEEKDAY=1
HOUR=7
MINUTE=17

fail() {
  echo "scout:install: $1" >&2
  exit 1
}

[[ "$(uname -s)" == "Darwin" ]] || fail "the scheduled scout run is set up for macOS (launchd) only."

for tool in claude gh git jq brew; do
  command -v "$tool" >/dev/null || fail "\`$tool\` is not on PATH."
done

claude auth status 2>/dev/null | jq -e '.loggedIn == true and .authMethod == "claude.ai"' >/dev/null ||
  fail "log in to Claude Code with your Claude subscription first: claude auth login"
gh auth status >/dev/null 2>&1 || fail "log in to GitHub first: gh auth login"

BREW_PREFIX="$(brew --prefix)"
CURL_BIN="$BREW_PREFIX/opt/curl/bin"
[[ -x "$CURL_BIN/curl" ]] ||
  fail "install Homebrew curl (macOS's own curl cannot verify certificates inside the sandbox): brew install curl"

# Highest installed Node 26 that satisfies >=26.13.1 (package.json engines).
NODE_BIN=""
shopt -s nullglob
node_dirs=("$HOME"/.nvm/versions/node/v26.*)
shopt -u nullglob
for dir in $( ((${#node_dirs[@]} > 0)) && printf '%s\n' "${node_dirs[@]}" | sort -V -r); do
  version="${dir##*/v}"
  minor="$(cut -d. -f2 <<<"$version")"
  patch="$(cut -d. -f3 <<<"$version")"
  if ((minor > 13 || (minor == 13 && patch >= 1))); then
    NODE_BIN="$dir/bin"
    break
  fi
done
[[ -n "$NODE_BIN" ]] || fail "install Node >=26.13.1 <27 with nvm (nvm install 26)."

GIT_NAME="$(git config --global user.name || true)"
GIT_EMAIL="$(git config --global user.email || true)"
[[ -n "$GIT_NAME" && -n "$GIT_EMAIL" ]] || fail "set git config --global user.name and user.email first."

REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
SOURCE_BRANCH="$(git -C "$REPO_DIR" rev-parse --abbrev-ref HEAD)"
SOURCE_COMMIT="$(git -C "$REPO_DIR" rev-parse --short HEAD)"
if [[ "$SOURCE_BRANCH" != "main" ]]; then
  echo "scout:install: warning: installing the scout scripts from branch $SOURCE_BRANCH, not main." >&2
fi
if [[ -n "$(git -C "$REPO_DIR" status --porcelain -- scripts/scout)" ]]; then
  echo "scout:install: warning: scripts/scout has uncommitted changes; installing them as they are." >&2
  SOURCE_COMMIT="$SOURCE_COMMIT+changes"
fi

mkdir -p "$SCOUT_HOME"/{bin,logs,runs,reports,gh,xdg,npm-cache,npm-cache-trusted} "$HOME/Library/LaunchAgents"
touch "$SCOUT_HOME/npmrc"

cat >"$SCOUT_HOME/env" <<EOF
# Written by npm run scout:install. Environment of every scout run.
export SCOUT_HOME="$SCOUT_HOME"
export PATH="$NODE_BIN:$CURL_BIN:$BREW_PREFIX/bin:$(dirname "$(command -v claude)"):/usr/bin:/bin:/usr/sbin:/sbin"
EOF

cat >"$SCOUT_HOME/gitconfig" <<EOF
# Written by npm run scout:install. Global git config of scout runs only.
[user]
	name = $GIT_NAME
	email = $GIT_EMAIL
[credential "https://github.com"]
	helper =
	helper = !$(command -v gh) auth git-credential
[init]
	defaultBranch = main
EOF

install -m 0755 "$SCRIPT_DIR/launcher.sh" "$SCOUT_HOME/bin/scout-races"

# The scripts that run outside the sandbox, and the sandbox settings. Copied
# from this checkout only: runs never take them from the clone. Read-only, and
# outside every folder the sandbox may write.
CURRENT="$SCOUT_HOME/bin/current"
if [[ -d "$CURRENT" ]]; then chmod -R u+w "$CURRENT"; fi
rm -rf "$CURRENT"
mkdir -p "$CURRENT"
for file in run-scout.sh report.sh guard.ts check-run.ts settings.json result.schema.json; do
  cp "$SCRIPT_DIR/$file" "$CURRENT/$file"
done
echo '{ "type": "module" }' >"$CURRENT/package.json"
echo "$SOURCE_BRANCH $SOURCE_COMMIT $(date '+%Y-%m-%d %H:%M')" >"$CURRENT/SOURCE"
chmod -R a-w "$CURRENT"

cat >"$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$SCOUT_HOME/bin/scout-races</string>
    <string>--scheduled</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Weekday</key>
    <integer>$WEEKDAY</integer>
    <key>Hour</key>
    <integer>$HOUR</integer>
    <key>Minute</key>
    <integer>$MINUTE</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>$SCOUT_HOME/logs/launchd.log</string>
  <key>StandardErrorPath</key>
  <string>$SCOUT_HOME/logs/launchd.log</string>
  <key>ProcessType</key>
  <string>Standard</string>
</dict>
</plist>
EOF
plutil -lint "$PLIST" >/dev/null

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl enable "gui/$(id -u)/$LABEL"
launchctl bootstrap "gui/$(id -u)" "$PLIST"

cat <<EOF
Installed the weekly scout-races run: Mondays at $(printf '%02d:%02d' "$HOUR" "$MINUTE") local time.
  Scout folder: $SCOUT_HOME
  Scripts from: $SOURCE_BRANCH $SOURCE_COMMIT (run npm run scout:install again after scripts/scout changes on main)
  Node:         $NODE_BIN
  Try it now:   npm run scout:run -- --dry-run --races <slug>
  Check it:     npm run scout:status
  Remove it:    npm run scout:uninstall
EOF
