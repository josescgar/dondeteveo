# Dondeteveo

"Where do I see you": a race-day cheering planner. Runners share a link so spectators know where and when to cheer during a race. No GPS, live tracking or accounts.

## Development

Use Node.js `>=26.13.1 <27`.

```bash
npm ci
npm run dev    # Astro dev server
npm run test   # unit tests + Playwright smoke tests
```

Project rules and the full command list are in `CLAUDE.md`; long-lived docs are indexed in `docs/README.md`; adding race data is in `CONTRIBUTING.md`.

## Weekly race scouting

The `scout-races` skill checks every watched race on its official pages and opens ready-to-review PRs for new or updated editions, plus issues for anything that needs a person. It runs every Monday at 07:17 local time on your Mac, with your logged-in Claude subscription (no API key) and your own `gh` login. It never merges: you review and merge its PRs. How it works and what it is allowed to do: `docs/engineering.md` and `docs/security-privacy.md` ("Scheduled Race Scouting", "Automated Scout Agent").

### Install

Requirements (macOS):

- Claude Code logged in with your Claude subscription: `claude auth login`, then `claude auth status` shows `"authMethod": "claude.ai"`.
- GitHub CLI logged in: `gh auth login`.
- Node 26 through nvm (`nvm install 26`), Homebrew `curl` and `jq` (`brew install curl jq`), and `git config --global user.name` / `user.email` set.

From this repository:

```bash
npm run scout:install
```

This creates `~/.dondeteveo-scout` (a private clone, logs and run folders) and loads the launchd job `com.dondeteveo.scout-races`. The scripts that run outside the sandbox are copied from the checkout you run it in, so run it from an up-to-date `main`, and again whenever `scripts/scout/`, Node or the schedule changes. Changes to the skill apply at the next run once they are on `main`.

### Run

Runs happen by themselves every Monday at 07:17. If the Mac is asleep then, the run starts when it wakes; if it is off, that week is skipped. To run now:

```bash
# Read and decide everything, create nothing (start here):
npm run scout:run -- --dry-run --races <slug>

# A full run, exactly like the scheduled one:
npm run scout:run

# Options: --races a,b  --max-prs n  --max-issues n  --discovery on|dry-run|off  --dry-run
```

To try a change to the skill before merging it, prefix the command with `SCOUT_REF=<branch>`. To try a change to `scripts/scout/`, run `npm run scout:install` from that branch first (and again from `main` afterwards).

Or start the installed job itself: `launchctl kickstart gui/$(id -u)/com.dondeteveo.scout-races`. A run takes a while (up to four hours at most) and uses your subscription's limits, so avoid starting one while you need Claude for other work.

### Check

```bash
npm run scout:status
```

It shows whether the job is installed and its last exit code, where the installed scripts came from (with a warning when they differ from your checkout), the last run's health, counts, summary and estimated usage, open scout PRs, and any open "Scout run needs attention" issue.

- A run that fails, opens nothing on a scheduled run, exceeds its caps or meets suspicious page content opens or comments on a **"Scout run needs attention"** issue and shows a macOS notification.
- Logs: `~/.dondeteveo-scout/logs/<run>.log` (plus `launcher.log` and `launchd.log`); results: `~/.dondeteveo-scout/reports/<run>/` (`summary.txt`, `assessment.json`, `claude-output.json`); the run's scratch files: `~/.dondeteveo-scout/runs/<run>/`. All are kept for eight weeks.

### Pause or remove

```bash
npm run scout:uninstall              # stop the schedule, keep logs
npm run scout:uninstall -- --purge   # also delete ~/.dondeteveo-scout
npm run scout:install                # resume
```
