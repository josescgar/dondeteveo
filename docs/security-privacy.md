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
- **Narrow credential:** the PAT belongs to a dedicated machine user whose only collaborator access is Write on this repository, with the `public_repo` scope (no `workflow` scope, so it cannot change workflows). It expires after 90 days. A stolen token can push branches and open PRs and issues here. Because `public_repo` covers all public repositories, it can also open issues, PRs and forks on any public repository as that account, but it can write nowhere else.
- **What the agent can reach:** an agent that can push can also read the token it pushes with. `GH_TOKEN` is kept off `npm ci` and off disk (git authenticates through `gh`), but during the run it is in the agent's environment, so an injected command could send it out. The limits above, and revoking the PAT, are the answer to that, not secrecy.
- **Secrets only on `main`:** `ANTHROPIC_API_KEY` and `GH_TOKEN` live in the `scout` GitHub Environment, which allows only the `main` branch. A Write collaborator who dispatches the workflow from a branch with a changed `package.json`, skill or workflow gets no secrets.
- **`main` is protected for everyone but admins:** the ruleset requires an approved PR and a passing `quality` check, dismisses stale approvals and requires approval of the most recent push. The agent cannot merge, approve its own PRs, push to `main` or add commits after the owner approves, so every change reaches the site only after the owner reviews it.
- **Tool allowlist is not a boundary:** the run gets an allowlist (git, gh, npm, node, curl, file copy and shell tools) and a short deny list (`gh pr merge`, `gh api`, `gh auth token`, secrets, workflows). With `node` and `curl` allowed, a determined injected command can get around both; they only keep an honest run from wandering. The boundary is GitHub: the account's access, the ruleset and the environment.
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
