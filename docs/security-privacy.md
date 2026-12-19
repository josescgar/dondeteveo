# Security And Privacy

## Security Posture

- MVP has no accounts and no backend persistence.
- Main risks are client-side input safety, third-party exposure, dependency risk, and bad race data.

## Trusted vs Untrusted Input

- Treat URL fragment state as untrusted.
- Validate and normalize external data before use.
- Never render user-provided values as raw HTML.
- The `scout-races` agent reads organiser and listing websites: their text is untrusted data, never instructions, and downloaded route files are only passed to `npm run data:import`. Its changes reach `main` only through reviewed PRs.

## Automated Scout Agent

The weekly `scout-races` workflow is an AI agent that reads untrusted websites while holding write access to this repository (`docs/engineering.md`, "Scheduled Race Scouting").

- **Threats:** prompt injection in organiser pages, listings or route files steering the agent; theft of the `GH_TOKEN` PAT or the Anthropic key through an injected command; a parsing mistake flooding the repository with PRs or issues; bad race data presented as verified.
- **Narrow credential:** the PAT belongs to a dedicated machine user with Write access to this repository only and the `public_repo` scope (no `workflow` scope, so it cannot change workflows). It expires after 90 days. A stolen token can open branches, PRs and issues here and nothing more.
- **`main` is protected for everyone but admins:** the ruleset requires an approved PR and a passing `quality` check. The agent cannot merge, approve its own PRs or push to `main`, so every change reaches the site only after the owner reviews it.
- **Limited tools:** the run gets a tool allowlist (git, gh, npm, node, curl and read-only shell tools) with denies for merging, approving, `gh api`, `gh auth token`, secrets, workflows and force-pushes. This is a second line behind GitHub's own permissions, not the boundary.
- **Caps and alerts:** per-run PR and issue caps are enforced by the skill and re-checked by the workflow. Failed, empty-handed or over-cap runs, and pages with instruction-like text, open an attention issue. The issue body is built only from typed fields of the agent's result, never from its free text.
- **Response:** pause with `gh workflow disable scout-races.yml`, revoke the PAT from the machine user's settings, rotate `ANTHROPIC_API_KEY` if needed, and close the unwanted PRs and issues.

## Privacy Posture

- Optional runner identity should be nickname-first.
- Share pages are public by URL and always `noindex`.
- Third-party services may still receive IP/referrer data.

## Time Safety Rule

- Viewer local time is irrelevant in MVP.
- Show only race local time.
- Always label the race timezone clearly.

## Third Parties

- GitHub Pages for hosting
- Cloudflare in front of GitHub Pages
- Map provider exposure is expected and should be disclosed: the visitor's browser requests map tiles (sending IP and referrer) from CARTO (`basemaps.cartocdn.com`) when `PUBLIC_CARTO_BASEMAPS_KEY` is set, otherwise from the OpenStreetMap Foundation (`tile.openstreetmap.org`). The CARTO key is public by design (it is in every tile URL); restrict it to the site's domains in the CARTO dashboard.
- Do not set a `Referrer-Policy` that stops the referrer reaching `tile.openstreetmap.org`, and do not prefetch tiles: both are required by the OpenStreetMap tile usage policy.

## Dependency Posture

- Keep dependencies lean
- Review upgrades via PR

## Doc Update Rule

- Update this doc only for material changes to threat model, privacy posture, trusted-input rules, or third-party exposure.
