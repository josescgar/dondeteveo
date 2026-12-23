# GitHub Workflow

## Planning Model

- Single milestone: `Initial project planning`
- Flat task issue list
- No GitHub epics
- No GitHub phases

## Labels

- `type/feature`, `type/fix`, `type/hotfix`, `type/chore`, `type/docs`, `type/refactor`
- `area/docs`, `area/product`, `area/architecture`, `area/data`, `area/engineering`, `area/workflow`, `area/security`
- `priority/p0`, `priority/p1`, `priority/p2`
- `status/planned`, `status/ready`, `status/blocked`: backlog state only. Once work starts, the linked PR shows progress, so there are no labels for it.

## Issue Writing

- Issues should be self-contained enough to work on without other context.
- Keep issue bodies concise, but include locked context, expected outputs, acceptance criteria, dependencies, validation, and docs impact.

## Branching

- Format: `<type>/<issue>-<slug>`, or `<type>/<slug>` when there is no issue
- Standard types: `feature`, `fix`, `hotfix`, `chore`, `docs`, `refactor`

## Pull Requests

- One task issue -> one branch -> one PR when possible
- Use Conventional Commits
- Squash merge only
- Never merge directly to `main`
- PRs must say either `docs updated` or `no docs needed`

## Review Rules

- Human review required before merge
- Separate-agent code review required for PRs that change app code, config, CI/CD, or data logic
- Docs-only changes may skip separate-agent code review

## Branch Protection Baseline

- PR required for `main`
- 1 approval required
- Resolved conversations required
- Required checks required
- Linear history required
- No direct pushes

## Required Checks

- `quality`
- `e2e-smoke`

## Deployment

- Every merge to `main` deploys to production.
- There are no versioned releases. Tags and GitHub Releases up to v0.37.0 are kept as history.

## Skills

- `scout-races` — checks watched races and discovery sources, then opens one PR per race edition, issues for anything that needs a person, and a watchlist refresh PR (see `docs/data-race-catalog.md`, Race Scouting). Branches `feature/scout-<slug>-<year>`, `fix/scout-<slug>-<year>` and `chore/scout-watchlist-<date>`; it never merges.
