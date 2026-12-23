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

The weekly `scout-races` run is an AI agent that reads untrusted websites and can write to this repository as the owner (`docs/engineering.md`, "Scheduled Race Scouting").

- **Threats:** instructions planted in a page or route file steering the agent; bad race data presented as verified; a mistake flooding the repository with PRs or issues.
- **Isolation:** each run is a new cloud machine with none of the owner's files, and no connectors. GitHub credentials stay outside it: a proxy adds them to requests, so the run cannot read or leak the token.
- **What it can still do:** GitHub sees the owner. Nothing technical in the run stops it from pushing to `main` or merging a PR; the skill's rules, its GitHub script and Claude Code's auto mode are what hold it back, and a determined injection could get past them. A ruleset on `main` that requires a pull request, with no bypass, would block direct pushes but not merges.
- **Network:** open, because organiser sites can be on any host. The repository is public, so its contents are not a secret the run could leak.
- **Review:** the skill opens PRs for the owner to review and merge.
- **Response:** turn the scheduled task off, close unwanted PRs and issues, revert anything on `main`, and review the Claude GitHub connection.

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
