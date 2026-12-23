/**
 * The GitHub reads and writes of the scout-races skill, through GitHub's REST
 * API (`gh api`). Claude Code cloud sessions refuse the GraphQL API that
 * `gh pr` and `gh issue` use, and REST works everywhere `gh` does.
 *
 * It offers only what the skill needs, on this repository only: there is no
 * merge, approval, close or delete, and a PR can only be opened from, or edited
 * on, a scout branch.
 *
 * Usage: node scripts/scout-github.ts <command> (see USAGE)
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

import {
  BASE_BRANCH,
  isAllowedLabel,
  isScoutBranch,
  PAGE_SIZE,
  parseItemNumber,
  pullEditProblem,
  REPOSITORY,
  toComment,
  toFiles,
  toIssue,
  toIssues,
  toPull,
} from "./scout-github/scout-github.logic.ts";

const USAGE = `Usage: node scripts/scout-github.ts <command>

Read (JSON on stdout):
  check                                    fail unless the repository can be read
  list-prs --state open|closed             open PRs include their files; closed include merged
  list-issues --state open|closed
  view-pr <n>                              with files, comments and mergeable
  view-issue <n>                           with comments

Write (URL on stdout):
  create-pr --head <scout branch> --title <title> --body-file <file>
  edit-pr <n> --body-file <file>           scout PRs only
  review-pr <n> --body-file <file>         always a COMMENT review
  create-issue --title <title> --body-file <file> [--label <name>]...
  comment <n> --body-file <file>           on a PR or an issue`;

const MAX_RESPONSE_BYTES = 64 * 1024 * 1024;
const MERGEABLE_ATTEMPTS = 5;
const MERGEABLE_WAIT_MS = 3000;

type Payload = Record<string, string | string[]>;

const api = (path: string, method = "GET", payload?: Payload): unknown => {
  const args = ["api", `repos/${REPOSITORY}${path}`, "--method", method];
  if (payload) args.push("--input", "-");
  const output = execFileSync("gh", args, {
    encoding: "utf8",
    input: payload ? JSON.stringify(payload) : "",
    maxBuffer: MAX_RESPONSE_BYTES,
    stdio: ["pipe", "pipe", "inherit"],
  });
  return JSON.parse(output);
};

const list = (path: string): unknown[] => {
  const items: unknown[] = [];
  const separator = path.includes("?") ? "&" : "?";
  for (let page = 1; ; page += 1) {
    const batch = api(`${path}${separator}per_page=${PAGE_SIZE}&page=${page}`);
    if (!Array.isArray(batch)) throw new Error(`${path} did not return a list`);
    items.push(...batch);
    if (batch.length < PAGE_SIZE) return items;
  }
};

const filesOf = (number: number) => toFiles(list(`/pulls/${number}/files`));
const commentsOf = (number: number) =>
  list(`/issues/${number}/comments`).map(toComment);

/** GitHub works out `mergeable` in the background, so the first answers can be unknown. */
const readPull = async (number: number) => {
  let pull = toPull(api(`/pulls/${number}`));
  for (
    let attempt = 1;
    attempt < MERGEABLE_ATTEMPTS &&
    pull.state === "OPEN" &&
    pull.mergeable === "UNKNOWN";
    attempt += 1
  ) {
    await new Promise((resolve) => setTimeout(resolve, MERGEABLE_WAIT_MS));
    pull = toPull(api(`/pulls/${number}`));
  }
  return pull;
};

const urlOf = (response: unknown): string => {
  const url = (response as { html_url?: unknown }).html_url;
  if (typeof url !== "string") throw new Error("GitHub returned no URL");
  return url;
};

const required = (value: string | undefined, option: string): string => {
  if (!value?.trim()) throw new Error(`Missing ${option}`);
  return value;
};

const run = async (): Promise<string> => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      state: { type: "string" },
      head: { type: "string" },
      title: { type: "string" },
      "body-file": { type: "string" },
      label: { type: "string", multiple: true },
    },
  });
  const [command, item, ...extra] = positionals;
  if (extra.length > 0) throw new Error(USAGE);

  const json = (value: unknown) => JSON.stringify(value, null, 2);
  const state = () => {
    if (values.state !== "open" && values.state !== "closed") {
      throw new Error("--state must be open or closed");
    }
    return values.state;
  };
  const body = () => {
    const file = required(values["body-file"], "--body-file");
    return required(readFileSync(file, "utf8"), `text in ${file}`);
  };

  switch (command) {
    case "check":
      api("");
      return `${REPOSITORY} is readable`;
    case "list-prs": {
      const wanted = state();
      const pulls = list(`/pulls?state=${wanted}`).map(toPull);
      return json(
        wanted === "open"
          ? pulls.map((pull) => ({ ...pull, files: filesOf(pull.number) }))
          : pulls,
      );
    }
    case "list-issues":
      return json(toIssues(list(`/issues?state=${state()}`)));
    case "view-pr": {
      const number = parseItemNumber(item);
      return json({
        ...(await readPull(number)),
        files: filesOf(number),
        comments: commentsOf(number),
      });
    }
    case "view-issue": {
      const number = parseItemNumber(item);
      return json({
        ...toIssue(api(`/issues/${number}`)),
        comments: commentsOf(number),
      });
    }
    case "create-pr": {
      const head = required(values.head, "--head");
      if (!isScoutBranch(head)) {
        throw new Error(`"${head}" is not a scout branch`);
      }
      const title = required(values.title, "--title");
      return urlOf(
        api("/pulls", "POST", { title, head, base: BASE_BRANCH, body: body() }),
      );
    }
    case "edit-pr": {
      const number = parseItemNumber(item);
      const problem = pullEditProblem(toPull(api(`/pulls/${number}`)));
      if (problem) throw new Error(`Cannot edit #${number}: ${problem}`);
      return urlOf(api(`/pulls/${number}`, "PATCH", { body: body() }));
    }
    case "review-pr":
      return urlOf(
        api(`/pulls/${parseItemNumber(item)}/reviews`, "POST", {
          event: "COMMENT",
          body: body(),
        }),
      );
    case "create-issue": {
      const title = required(values.title, "--title");
      const labels = values.label ?? [];
      if (!labels.every(isAllowedLabel)) {
        throw new Error("only a person may approve a race with that label");
      }
      return urlOf(
        api("/issues", "POST", {
          title,
          body: body(),
          labels,
        }),
      );
    }
    case "comment":
      return urlOf(
        api(`/issues/${parseItemNumber(item)}/comments`, "POST", {
          body: body(),
        }),
      );
    default:
      throw new Error(USAGE);
  }
};

run()
  .then((output) => {
    console.log(output);
  })
  .catch((error: unknown) => {
    console.error(
      `scout-github failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
