import { describe, expect, it } from "vitest";

import {
  isAllowedLabel,
  isScoutBranch,
  parseItemNumber,
  pullEditProblem,
  REPOSITORY,
  toComment,
  toFiles,
  toIssue,
  toIssues,
  toPull,
} from "./scout-github.logic";

const pull = {
  number: 7,
  title: "feat(data): add ibiza-12k 2027 edition",
  state: "open",
  merged_at: null,
  body: null,
  html_url: "https://github.com/josescgar/dondeteveo/pull/7",
  head: {
    ref: "feature/scout-ibiza-12k-2027",
    repo: { full_name: REPOSITORY },
  },
};
const issue = {
  number: 8,
  title: "Add race data for X",
  state: "closed",
  state_reason: "not_planned",
  body: null,
  html_url: "https://github.com/josescgar/dondeteveo/issues/8",
  labels: [{ name: "area/data", color: "fff" }],
};

describe("toPull", () => {
  it("uses the field names the jq checks read", () => {
    expect(toPull(pull)).toEqual({
      number: 7,
      title: pull.title,
      state: "OPEN",
      headRefName: "feature/scout-ibiza-12k-2027",
      headRepository: REPOSITORY,
      body: "",
      url: pull.html_url,
      mergeable: "UNKNOWN",
    });
  });

  it("tells merged from closed", () => {
    expect(toPull({ ...pull, state: "closed" }).state).toBe("CLOSED");
    expect(
      toPull({ ...pull, state: "closed", merged_at: "2026-12-01T00:00:00Z" })
        .state,
    ).toBe("MERGED");
  });

  it("maps mergeable", () => {
    expect(toPull({ ...pull, mergeable: true }).mergeable).toBe("MERGEABLE");
    expect(toPull({ ...pull, mergeable: false }).mergeable).toBe("CONFLICTING");
  });

  it("accepts a PR whose fork was deleted", () => {
    const orphan = { ...pull, head: { ref: "patch-1", repo: null } };
    expect(toPull(orphan).headRepository).toBeNull();
  });

  it("rejects a response with missing fields", () => {
    expect(() => toPull({ message: "Not Found" })).toThrow();
  });
});

describe("issues, comments and files", () => {
  it("maps an issue", () => {
    expect(toIssue(issue)).toMatchObject({
      state: "CLOSED",
      stateReason: "NOT_PLANNED",
      body: "",
      labels: [{ name: "area/data" }],
    });
  });

  it("leaves pull requests out of issue lists", () => {
    const listed = toIssues([issue, { ...issue, number: 9, pull_request: {} }]);
    expect(listed.map(({ number }) => number)).toEqual([8]);
  });

  it("keeps the comment author's association", () => {
    expect(
      toComment({
        body: "file attached",
        author_association: "OWNER",
        created_at: "2026-12-01T00:00:00Z",
        html_url: "https://example.com",
      }).authorAssociation,
    ).toBe("OWNER");
  });

  it("maps files to paths", () => {
    expect(toFiles([{ filename: "watchlist/races/x.json" }])).toEqual([
      { path: "watchlist/races/x.json" },
    ]);
  });
});

describe("write limits", () => {
  it.each([
    "feature/scout-ibiza-12k-2027",
    "fix/scout-ibiza-12k-2027-20270104",
    "chore/scout-watchlist-2026-12-28",
  ])("accepts %s", (branch) => {
    expect(isScoutBranch(branch)).toBe(true);
  });

  it.each([
    "main",
    "feature/ibiza",
    "chore/scout-watchlist-",
    "someone:feature/scout-x-2027",
    "feature/scout-x-2027\nmain",
  ])("refuses %j", (branch) => {
    expect(isScoutBranch(branch)).toBe(false);
  });

  it("edits only open scout PRs of this repository", () => {
    const scout = toPull(pull);
    expect(pullEditProblem(scout)).toBeNull();
    expect(pullEditProblem({ ...scout, state: "MERGED" })).not.toBeNull();
    expect(pullEditProblem({ ...scout, headRefName: "main" })).not.toBeNull();
    expect(
      pullEditProblem({ ...scout, headRepository: "someone/dondeteveo" }),
    ).not.toBeNull();
  });

  it("leaves the approval label to people", () => {
    expect(isAllowedLabel("status/planned")).toBe(true);
    expect(isAllowedLabel("status/ready")).toBe(false);
    expect(isAllowedLabel("Status/Ready ")).toBe(false);
  });

  it("accepts only plain item numbers", () => {
    expect(parseItemNumber("145")).toBe(145);
    for (const value of [undefined, "0", "1/merge", "../x", "-1"]) {
      expect(() => parseItemNumber(value)).toThrow();
    }
  });
});
