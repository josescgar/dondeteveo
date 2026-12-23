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

The `scout-races` skill runs every week as a Claude Code [scheduled task](https://code.claude.com/docs/en/routines) in the cloud, so no computer has to be on. It uses the owner's Claude plan and GitHub connection; the repository holds no secret for it.

| Setting       | Value                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Schedule      | Weekly, a new session each time                                                                                                  |
| Environment   | Its own cloud environment with **Full** network access: organiser and listing sites can be on any host                           |
| Connectors    | None: the run reads untrusted pages. Create the task outside a Claude project, because a run there gets the project's connectors |
| Caps          | 5 edition PRs and 5 issues per run (the skill's defaults)                                                                        |
| Node.js       | The run installs Node 26 itself                                                                                                  |
| Start by hand | "Run now" on the task's page                                                                                                     |
| Pause         | Turn the task off on its page                                                                                                    |

- GitHub reads and writes go through `scripts/scout-github.ts`, because cloud sessions refuse the GraphQL API behind `gh pr` and `gh issue`. It has no merge, approve, close or delete command.
- A task's history shows how the session ended, not whether the work was done. A run that stops early or reads nothing opens a `Scout run needs attention` issue. A run that hits a usage limit, crashes, or cannot install dependencies or reach GitHub leaves no issue. So a week in which no watchlist PR was opened or updated (its body gives the run date) also means something is wrong.
- Cloud sessions cannot download files attached to GitHub issues. A route file for the scout goes on a branch named `route-files/<slug>-<year>` instead.

Limits and risks: `docs/security-privacy.md`, "Automated Scout Agent".

## Dependency Hygiene

- Keep dependencies lean
- Review upgrades via PR
- Commit the lockfile
