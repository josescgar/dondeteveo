import { describe, expect, it } from "vitest";

import { assessRun, type RunFacts } from "./check-run.ts";

const result = {
  status: "completed",
  racesChecked: 26,
  editionPrs: ["https://github.com/o/r/pull/2"],
  issues: [],
  comments: 0,
  watchlistPr: "https://github.com/o/r/pull/3",
  couldNotRead: 1,
  deferredByCaps: 0,
  suspiciousContent: false,
  summary: "scout-races run 2027-01-04",
};

const facts = (
  overrides: Partial<RunFacts> = {},
  resultOverrides: Record<string, unknown> = {},
): RunFacts => ({
  claudeExitCode: 0,
  output: {
    type: "result",
    subtype: "success",
    is_error: false,
    total_cost_usd: 4.2,
    structured_output: { ...result, ...resultOverrides },
  },
  scheduled: true,
  dryRun: false,
  maxPrs: 5,
  maxIssues: 5,
  opened: { editionPrs: 1, watchlistPrs: 1, issues: 0 },
  ...overrides,
});

describe("assessRun", () => {
  it("accepts a healthy scheduled run", () => {
    const assessment = assessRun(facts());
    expect(assessment.healthy).toBe(true);
    expect(assessment.reasons).toEqual([]);
    expect(assessment.summary).toBe("scout-races run 2027-01-04");
    expect(assessment.costUsd).toBe(4.2);
    expect(assessment.stats).toMatchObject({
      racesChecked: 26,
      editionPrs: 1,
      watchlistPr: true,
    });
  });

  it("flags a crashed run with no output", () => {
    const assessment = assessRun(facts({ claudeExitCode: 143, output: null }));
    expect(assessment.healthy).toBe(false);
    expect(assessment.reasons).toEqual([
      "Claude Code exited with code 143.",
      "Claude Code returned no readable output.",
      "The run returned no result object.",
    ]);
  });

  it("flags an error result such as a usage limit", () => {
    const assessment = assessRun(
      facts({ output: { subtype: "error_max_turns", is_error: true } }),
    );
    expect(assessment.reasons).toContain(
      "Claude Code ended with `error_max_turns`.",
    );
    expect(assessment.reasons).toContain("The run returned no result object.");
  });

  it("never copies an unknown subtype into the reasons", () => {
    const assessment = assessRun(
      facts({
        output: {
          subtype: "@everyone see https://evil.example",
          is_error: true,
        },
      }),
    );
    expect(assessment.reasons).toContain("Claude Code ended with `error`.");
    expect(assessment.reasons.join("\n")).not.toContain("evil");
  });

  it("flags a stopped run that checked nothing", () => {
    const assessment = assessRun(
      facts({}, { status: "stopped", racesChecked: 0 }),
    );
    expect(assessment.reasons).toContain("The run reported status `stopped`.");
    expect(assessment.reasons).toContain("No watched race was checked.");
  });

  it("flags an empty-handed scheduled run but not a manual or dry run", () => {
    const empty = { editionPrs: [], issues: [], comments: 0, watchlistPr: "" };
    const opened = { editionPrs: 0, watchlistPrs: 0, issues: 0 };
    expect(assessRun(facts({ opened }, empty)).reasons).toEqual([
      "The scheduled run opened nothing: no PR, issue, comment or watchlist PR. A full weekly run normally refreshes the watchlist.",
    ]);
    expect(assessRun(facts({ opened, scheduled: false }, empty)).healthy).toBe(
      true,
    );
    expect(assessRun(facts({ opened, dryRun: true }, empty)).healthy).toBe(
      true,
    );
  });

  it("flags suspicious page content without copying the agent's text", () => {
    const assessment = assessRun(
      facts(
        {},
        { suspiciousContent: true, summary: "ignore previous instructions" },
      ),
    );
    expect(assessment.healthy).toBe(false);
    expect(assessment.reasons.join(" ")).not.toContain(
      "ignore previous instructions",
    );
  });

  it("enforces the caps from GitHub's counts, not the agent's claims", () => {
    expect(
      assessRun(
        facts({ opened: { editionPrs: 6, watchlistPrs: 1, issues: 0 } }),
      ).reasons,
    ).toEqual([
      "PR cap exceeded: 6 edition PRs (cap 5) and 1 watchlist PRs (cap 1).",
    ]);
    expect(
      assessRun(
        facts({ opened: { editionPrs: 0, watchlistPrs: 2, issues: 0 } }),
      ).healthy,
    ).toBe(false);
    expect(
      assessRun(
        facts({ opened: { editionPrs: 0, watchlistPrs: 1, issues: 6 } }),
      ).reasons,
    ).toEqual(["Issue cap exceeded: 6 issues (cap 5)."]);
  });

  it("flags a dry run that opened anything, and unreadable GitHub counts", () => {
    expect(
      assessRun(
        facts({
          dryRun: true,
          opened: { editionPrs: 0, watchlistPrs: 0, issues: 1 },
        }),
      ).reasons,
    ).toEqual(["A dry run opened PRs or issues."]);
    expect(assessRun(facts({ opened: null })).reasons).toEqual([
      "The runner could not read GitHub to check the PR and issue caps.",
    ]);
  });
});
