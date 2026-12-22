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

The weekly `scout-races` run is an AI agent on the owner's Mac that reads untrusted websites while holding the owner's GitHub login (`docs/engineering.md`, "Scheduled Race Scouting").

- **Threats:** prompt injection in organiser pages, listings or route files steering the agent; theft of the owner's GitHub token or local files through an injected command; persistence on the Mac; a parsing mistake flooding the repository with PRs or issues; bad race data presented as verified.
- **The token is exposed to the run:** `GH_TOKEN` is the owner's own `gh` token (all of the owner's repositories, plus the `workflow` and `admin:public_key` scopes). GitHub cannot stop it merging or pushing to `main`, and the agent's commands can read it. An injected command that gets past the guard could use it anywhere until the owner revokes it (GitHub → Settings → Applications → GitHub CLI, then `gh auth login`). This was chosen over a narrower fine-grained token for simplicity; that token remains the stronger option.
- **OS sandbox for every Bash command** (`scripts/scout/settings.json`): commands cannot read the home folder except the scout folder and Node (so no `~/.ssh`, keychain files, browser data or other projects), and can write only the clone, the run folder and the npm cache. Unsandboxed retries are disabled. The network is open, because organiser sites are arbitrary, so the sandbox does not stop data leaving.
- **No persistence:** the clone is deleted and re-cloned from `main` before every run, and everything that runs outside the sandbox (runner, guard, result check, settings) is copied from that fresh clone into `bin/current`, which sandboxed commands cannot write.
- **Guard hook** (`scripts/scout/guard.ts`, unit-tested): refuses merges, readying or approving PRs, `gh api`, `gh auth` other than `status`, repository, secret, workflow, release, key and gist commands, force, delete, mirror or tag pushes, pushes to `main`, git config, remote or credential changes, `git -c`, reading the token or environment, keychain access, nested `claude`, `gh` body files from outside the scout folder, and file tools outside the scout folder or inside `.git`, `.github`, `.claude` or `.husky`. It catches mistakes and naive injection; with `node` and `curl` allowed, a determined injection could get around it.
- **No other tools:** the run loads no user settings, plugins or MCP servers (`--setting-sources project --strict-mcp-config`), so it cannot reach email, chat or drive connectors, and `dontAsk` mode refuses anything not pre-approved.
- **Caps and alerts:** per-run caps are enforced by the skill and re-checked against GitHub. Failed, empty-handed or over-cap runs, and pages with instruction-like text, open an attention issue and a notification. The issue body never copies the agent's text.
- **Review:** nothing reaches `main` without the owner merging the PR.
- **Response:** `npm run scout:uninstall`, revoke the GitHub CLI token and log in again, close unwanted PRs and issues, and check the account's SSH keys and the repository's settings.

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
