/**
 * Decides whether a scheduled scout-races run was healthy, from the Claude
 * Code JSON output and the PR and issue counts the runner read from GitHub.
 * The reasons are fixed strings and numbers only: the agent's free text is
 * never copied into them, because they end up in a public issue.
 *
 * Usage (from run-scout.sh):
 *   node check-run.ts --output <claude-output.json> --exit <code>
 *     --scheduled <true|false> --dry-run <true|false>
 *     --max-prs <n> --max-issues <n>
 *     --edition-prs <n|unknown> --watchlist-prs <n|unknown> --issues <n|unknown>
 * Prints JSON: { healthy, reasons, summary, costUsd, stats }.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

export type OpenedCounts = {
  editionPrs: number;
  watchlistPrs: number;
  issues: number;
};

export type RunFacts = {
  claudeExitCode: number;
  /** Parsed `claude -p --output-format json` output, or null when missing or invalid. */
  output: unknown;
  scheduled: boolean;
  dryRun: boolean;
  maxPrs: number;
  maxIssues: number;
  /** Null when the runner could not read GitHub. */
  opened: OpenedCounts | null;
};

export type RunStats = {
  racesChecked: number;
  editionPrs: number;
  issues: number;
  comments: number;
  watchlistPr: boolean;
  couldNotRead: number;
  deferredByCaps: number;
};

export type RunAssessment = {
  healthy: boolean;
  reasons: string[];
  summary: string;
  costUsd: number | null;
  stats: RunStats | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const count = (value: unknown): number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : 0;

const statsOf = (result: Record<string, unknown>): RunStats => ({
  racesChecked: count(result.racesChecked),
  editionPrs: Array.isArray(result.editionPrs) ? result.editionPrs.length : 0,
  issues: Array.isArray(result.issues) ? result.issues.length : 0,
  comments: count(result.comments),
  watchlistPr:
    typeof result.watchlistPr === "string" && result.watchlistPr !== "",
  couldNotRead: count(result.couldNotRead),
  deferredByCaps: count(result.deferredByCaps),
});

/** Result subtypes of `claude -p --output-format json`; anything else is reported as `error`. */
const KNOWN_SUBTYPES = new Set([
  "success",
  "error_max_turns",
  "error_during_execution",
  "error_max_budget_usd",
  "error_max_structured_output_retries",
]);

export const assessRun = (facts: RunFacts): RunAssessment => {
  const reasons: string[] = [];
  const output = isRecord(facts.output) ? facts.output : null;
  const costUsd =
    output && typeof output.total_cost_usd === "number"
      ? output.total_cost_usd
      : null;

  if (facts.claudeExitCode !== 0) {
    reasons.push(`Claude Code exited with code ${facts.claudeExitCode}.`);
  }
  if (!output) {
    reasons.push("Claude Code returned no readable output.");
  } else if (output.is_error === true || output.subtype !== "success") {
    const subtype =
      typeof output.subtype === "string" &&
      KNOWN_SUBTYPES.has(output.subtype) &&
      output.subtype !== "success"
        ? output.subtype
        : "error";
    reasons.push(`Claude Code ended with \`${subtype}\`.`);
  }

  const result =
    output && isRecord(output.structured_output)
      ? output.structured_output
      : null;
  let stats: RunStats | null = null;
  let summary = "";
  if (!result) {
    reasons.push("The run returned no result object.");
  } else {
    stats = statsOf(result);
    summary = typeof result.summary === "string" ? result.summary : "";
    if (result.status !== "completed") {
      reasons.push(
        `The run reported status \`${result.status === "stopped" ? "stopped" : "missing"}\`.`,
      );
    }
    if (stats.racesChecked === 0) {
      reasons.push("No watched race was checked.");
    }
    const produced =
      stats.editionPrs +
      stats.issues +
      stats.comments +
      (stats.watchlistPr ? 1 : 0);
    if (facts.scheduled && !facts.dryRun && produced === 0) {
      reasons.push(
        "The scheduled run opened nothing: no PR, issue, comment or watchlist PR. A full weekly run normally refreshes the watchlist.",
      );
    }
    if (result.suspiciousContent === true) {
      reasons.push(
        "A page contained text that looked like instructions; see the run summary in the local log.",
      );
    }
  }

  if (!facts.opened) {
    reasons.push(
      "The runner could not read GitHub to check the PR and issue caps.",
    );
  } else {
    const { editionPrs, watchlistPrs, issues } = facts.opened;
    if (editionPrs > facts.maxPrs || watchlistPrs > 1) {
      reasons.push(
        `PR cap exceeded: ${editionPrs} edition PRs (cap ${facts.maxPrs}) and ${watchlistPrs} watchlist PRs (cap 1).`,
      );
    }
    if (issues > facts.maxIssues) {
      reasons.push(
        `Issue cap exceeded: ${issues} issues (cap ${facts.maxIssues}).`,
      );
    }
    if (facts.dryRun && editionPrs + watchlistPrs + issues > 0) {
      reasons.push("A dry run opened PRs or issues.");
    }
  }

  return { healthy: reasons.length === 0, reasons, summary, costUsd, stats };
};

const readOutput = (file: string): unknown => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};

const toCount = (value: string | undefined): number | null =>
  value !== undefined && /^\d+$/.test(value) ? Number(value) : null;

const main = (): number => {
  const { values } = parseArgs({
    options: {
      output: { type: "string" },
      exit: { type: "string" },
      scheduled: { type: "string" },
      "dry-run": { type: "string" },
      "max-prs": { type: "string" },
      "max-issues": { type: "string" },
      "edition-prs": { type: "string" },
      "watchlist-prs": { type: "string" },
      issues: { type: "string" },
    },
  });
  const editionPrs = toCount(values["edition-prs"]);
  const watchlistPrs = toCount(values["watchlist-prs"]);
  const issues = toCount(values.issues);
  const assessment = assessRun({
    claudeExitCode: toCount(values.exit) ?? 1,
    output: values.output ? readOutput(values.output) : null,
    scheduled: values.scheduled === "true",
    dryRun: values["dry-run"] === "true",
    maxPrs: toCount(values["max-prs"]) ?? 5,
    maxIssues: toCount(values["max-issues"]) ?? 5,
    opened:
      editionPrs === null || watchlistPrs === null || issues === null
        ? null
        : { editionPrs, watchlistPrs, issues },
  });
  console.log(JSON.stringify(assessment));
  return 0;
};

if (import.meta.main) {
  process.exitCode = main();
}
