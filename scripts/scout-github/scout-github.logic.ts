/**
 * Pure part of `scripts/scout-github.ts`: turns GitHub REST responses into the
 * field names the scout-races `jq` checks read, and decides which writes a
 * scout run may make.
 */
import { z } from "zod";

export const REPOSITORY = "josescgar/dondeteveo";
export const BASE_BRANCH = "main";
export const PAGE_SIZE = 100;

/** Branch names a scout run uses (`references/github-items.md`, "Names and markers"). */
const SCOUT_BRANCH =
  /^(?:(?:feature|fix)\/scout-[a-z0-9]+(?:-[a-z0-9]+)*|chore\/scout-watchlist-\d{4}-\d{2}-\d{2})$/;

const pullSchema = z.object({
  number: z.number(),
  title: z.string(),
  state: z.enum(["open", "closed"]),
  merged_at: z.string().nullish(),
  body: z.string().nullish(),
  html_url: z.string(),
  mergeable: z.boolean().nullish(),
  head: z.object({
    ref: z.string(),
    repo: z.object({ full_name: z.string() }).nullish(),
  }),
});

const issueSchema = z.object({
  number: z.number(),
  title: z.string(),
  state: z.enum(["open", "closed"]),
  state_reason: z.string().nullish(),
  body: z.string().nullish(),
  html_url: z.string(),
  labels: z.array(z.object({ name: z.string() })),
  pull_request: z.unknown().optional(),
});

const commentSchema = z.object({
  body: z.string().nullish(),
  author_association: z.string(),
  created_at: z.string(),
  html_url: z.string(),
});

const fileSchema = z.object({ filename: z.string() });

export type PullState = "OPEN" | "CLOSED" | "MERGED";
export type Mergeable = "MERGEABLE" | "CONFLICTING" | "UNKNOWN";

const mergeableOf = (value: boolean | null | undefined): Mergeable => {
  if (value === true) return "MERGEABLE";
  return value === false ? "CONFLICTING" : "UNKNOWN";
};

export const toPull = (raw: unknown) => {
  const pull = pullSchema.parse(raw);
  const state: PullState = pull.merged_at
    ? "MERGED"
    : pull.state === "open"
      ? "OPEN"
      : "CLOSED";
  return {
    number: pull.number,
    title: pull.title,
    state,
    headRefName: pull.head.ref,
    headRepository: pull.head.repo?.full_name ?? null,
    body: pull.body ?? "",
    url: pull.html_url,
    mergeable: mergeableOf(pull.mergeable),
  };
};

export const toFiles = (raw: unknown[]) =>
  raw.map((file) => ({ path: fileSchema.parse(file).filename }));

export const toIssue = (raw: unknown) => {
  const issue = issueSchema.parse(raw);
  return {
    number: issue.number,
    title: issue.title,
    state: issue.state === "open" ? "OPEN" : "CLOSED",
    stateReason: issue.state_reason?.toUpperCase() ?? null,
    body: issue.body ?? "",
    labels: issue.labels.map(({ name }) => ({ name })),
    url: issue.html_url,
  };
};

/** GitHub's issues endpoints also return pull requests; the scout lists them apart. */
export const toIssues = (raw: unknown[]) =>
  raw
    .filter((item) => issueSchema.parse(item).pull_request === undefined)
    .map(toIssue);

export const toComment = (raw: unknown) => {
  const comment = commentSchema.parse(raw);
  return {
    body: comment.body ?? "",
    authorAssociation: comment.author_association,
    createdAt: comment.created_at,
    url: comment.html_url,
  };
};

export const isScoutBranch = (branch: string): boolean =>
  SCOUT_BRANCH.test(branch);

/** Why a scout run may not change this PR's text, or null when it may. */
export const pullEditProblem = (
  pull: Pick<
    ReturnType<typeof toPull>,
    "state" | "headRefName" | "headRepository"
  >,
): string | null => {
  if (pull.state !== "OPEN") return "the pull request is not open";
  if (pull.headRepository !== REPOSITORY || !isScoutBranch(pull.headRefName)) {
    return "the pull request is not on a scout branch of this repository";
  }
  return null;
};

/** The label a person adds to approve a discovered race; a scout run never sets it. */
const APPROVAL_LABEL = "status/ready";

/** GitHub label names ignore case. */
export const isAllowedLabel = (label: string): boolean =>
  label.trim().toLowerCase() !== APPROVAL_LABEL;

export const parseItemNumber = (value: string | undefined): number => {
  if (!value || !/^[1-9]\d*$/.test(value)) {
    throw new Error(`Expected a PR or issue number, got "${value ?? ""}"`);
  }
  return Number(value);
};
