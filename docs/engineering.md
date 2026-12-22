# Engineering

## Principles

- Prefer simple, explicit code.
- Keep modules focused.
- Optimize for readability and maintainability first.

## Code Rules

- No magic numbers or repeated hardcoded domain strings.
- Use named constants.
- Prefer constants + literal union types for shared domain values.
- Use named exports by default.
- Keep components thin.
- Move business logic out of JSX into co-located logic files.

## TypeScript

- Strict mode on
- No `any` without strong justification
- Validate external input at boundaries

## Astro And Preact

- Astro by default
- Preact only for interactive islands
- Avoid `preact/compat` unless required by a dependency
- Use the lightest hydration directive that works

## Project Structure

- Unit tests are co-located with feature logic.
- E2E tests live under root `tests/`.
- Shared generic code lives in `src/lib/`.

## Testing

- Vitest for logic, parsing, validation, and transforms
- Playwright for smoke E2E flows

## Toolchain

- Node.js `>=26.13.1 <27`

## Build Variables

Public build-time variables are listed in `.env.example`. Each one is passed to the deploy build in `.github/workflows/ci.yml` from a GitHub Actions secret with exactly the same name. The site must build and run with every one of them unset.

- `PUBLIC_CF_ANALYTICS_TOKEN`: Cloudflare Web Analytics beacon; unset disables analytics.
- `PUBLIC_CARTO_BASEMAPS_KEY`: CARTO Basemaps key for the light map tiles; unset falls back to OpenStreetMap tiles.

## Pre-commit Hooks

Configured via Husky + lint-staged. Runs automatically on `git commit`:

- `*.{js,mjs,cjs,ts,mts,cts,jsx,tsx,astro}` → ESLint fix + Prettier format
- `*.{json,md,css,yml,yaml}` → Prettier format only

Prevents lint and format regressions from reaching CI.

## CI/CD Baseline

- Branch pushes run `quality` only (lint, typecheck, unit tests, race data validation, build) — fast feedback, no browser overhead
- PRs run the full suite: `quality` → `e2e-smoke` (depends on `quality`)
- All jobs run on `ubuntu-latest`; no macOS runners
- Deploy is currently disabled (stubbed in `ci.yml`)

## Scheduled Race Scouting

The `scout-races` skill (`.claude/skills/scout-races/`) runs every week on the owner's Mac, so the catalog stays current without anyone remembering to look. Install, run and check it as the README says (`README.md`, "Weekly race scouting").

- **Runner:** a launchd LaunchAgent (`com.dondeteveo.scout-races`) starts `~/.dondeteveo-scout/bin/scout-races` on Mondays at 07:17 local time. launchd rather than `crontab` because it runs a missed job when the Mac wakes; a week when the Mac stays off is skipped.
- **No API billing, no extra account:** `claude -p` runs with the logged-in Claude subscription; the runner unsets `ANTHROPIC_API_KEY` and checks that `claude auth status` reports `claude.ai` before starting. GitHub actions use the owner's own `gh` login. Nothing needs a secret or an environment variable, so `.env.example` is unchanged.
- **Each run:** the launcher re-clones `main` into `~/.dondeteveo-scout/repo` and copies `scripts/scout/{run-scout.sh,guard.ts,check-run.ts,settings.json,result.schema.json}` into `bin/current`, a folder the run cannot write. The runner runs `npm ci`, then `claude -p` with `scripts/scout/settings.json` (`dontAsk` mode, OS sandbox for Bash, guard hook), no user settings, plugins or MCP servers, and a four-hour watchdog. The skill's result object comes back through `--json-schema`.
- **Caps:** the skill caps edition PRs and issues per run (default 5 each, plus the one watchlist PR). After the run, the runner counts scout PRs (by branch prefix) and scout issues (by title) created on GitHub since the run started, and fails the run if they exceed the caps.
- **Failures are visible:** `scripts/scout/check-run.ts` flags a crash, an error result (for example a usage limit), no result, no race checked, a scheduled run that opened nothing, a cap exceeded, or a page with instruction-like text. The runner then opens (or comments on) a "Scout run needs attention" issue and shows a macOS notification. The issue body holds only fixed reasons and numbers. Every run leaves a log in `~/.dondeteveo-scout/logs/` and its result in `~/.dondeteveo-scout/runs/<run>/`, both kept for eight weeks.
- **Usage:** a run spends subscription usage and can use up part of the five-hour limit, which is why it runs early on Monday. `npm run scout:status` shows each run's estimated usage.
- **Pause or remove:** `npm run scout:uninstall` (add `-- --purge` to delete `~/.dondeteveo-scout`); `npm run scout:install` again to resume. A change to `scripts/scout/` takes effect at the next run once it is on `main`, except `launcher.sh`, which needs `npm run scout:install` again.

## Dependency Hygiene

- Keep dependencies lean
- Review upgrades via PR
- Commit the lockfile
