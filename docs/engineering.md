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

`.env.example` also lists, commented out, the CI-only secrets of the scout workflow (`ANTHROPIC_API_KEY`, `GH_TOKEN`); they are never set locally and never reach the site build.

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

`.github/workflows/scout-races.yml` runs the `scout-races` skill (`.claude/skills/scout-races/`) with Claude Code (`anthropics/claude-code-action`) so the catalog stays current without anyone remembering to look.

- **Schedule:** Mondays 05:17 UTC. Scheduled runs use the workflow on `main`.
- **Manual run:** Actions → "Scout races" → Run workflow, or `gh workflow run scout-races.yml --repo josescgar/dondeteveo -f dry_run=true`. Inputs: `races`, `max_prs`, `max_issues` (0–10, default 5), `discovery`, `dry_run`. Inputs are validated before they reach the prompt.
- **Pause:** `gh workflow disable scout-races.yml --repo josescgar/dondeteveo` (resume with `gh workflow enable`). To stop it acting immediately, also revoke the `GH_TOKEN` PAT.
- **Identity and permissions:** everything the run creates is authored by a dedicated scout machine user through a classic PAT with only the `public_repo` scope, stored as the `GH_TOKEN` secret. The account is a Write collaborator on this repository only. A fine-grained PAT is not possible: those only reach repositories owned by their own account or its organisations. A PAT is used rather than `GITHUB_TOKEN` because PRs opened with `GITHUB_TOKEN` do not trigger CI, and rather than a GitHub App token because those expire after one hour, shorter than a full run. The job's own `GITHUB_TOKEN` is read-only. `GH_TOKEN` is set only on the steps that call GitHub (not on `npm ci`), checkout keeps no credentials on disk, and git authenticates through `gh auth git-credential`, which reads the token from the environment of the step that pushes.
- **Secrets environment:** the scout job runs in the `scout` GitHub Environment, which holds `ANTHROPIC_API_KEY` and `GH_TOKEN` and allows deployments from `main` only. A dispatch from another branch (for example one with a changed `package.json` or skill) therefore gets no secrets. Keep these secrets out of repository-level secrets.
- **No merge, no push to `main`:** a repository ruleset on `main` requires a PR with one approval and a passing `quality` check, dismisses approvals when new commits are pushed, requires approval of the most recent push, and blocks force-pushes and deletion; only repository admins bypass it. The machine user is not an admin and cannot approve its own PRs, nor slip a commit into a PR after you approve it. These GitHub settings are the control. The run's tool deny list (`gh pr merge`, `gh api`, `gh auth token`, secrets, workflows) only stops obvious commands it never needs; with `node` and `curl` allowed it is not a boundary.
- **Caps:** the skill caps edition PRs and issues per run (default 5 each, plus the one watchlist PR). After the run, the workflow counts what the machine user opened and fails if it went over.
- **Cost:** `--max-budget-usd` (`SCOUT_MAX_BUDGET_USD` in the workflow) caps estimated spend per run; each run's estimated cost is in its job summary.
- **Failures are visible:** a `report` job, using its own `GITHUB_TOKEN` with `issues: write`, opens (or comments on) a "Scout run needs attention" issue and fails the workflow when the scout job failed, no result came back, no race was checked, a scheduled run opened nothing (a full weekly run normally refreshes the watchlist; manual runs are not checked for this, since a run limited to a few races or a same-day rerun can rightly open nothing), a cap was exceeded, or a page contained instruction-like text.
- **Secrets:** `ANTHROPIC_API_KEY` and `GH_TOKEN`, in the `scout` environment, named like the variables they populate and listed in `.env.example`. Rotate the PAT before it expires (90 days); an expired token shows up as a failed run and an attention issue.

## Dependency Hygiene

- Keep dependencies lean
- Review upgrades via PR
- Commit the lockfile
