/**
 * PreToolUse hook for scheduled scout-races runs (scripts/scout/settings.json).
 *
 * The run uses the owner's own GitHub login, which can merge PRs; GitHub
 * cannot tell the scout run and the owner apart. This hook refuses every
 * GitHub action the skill does not need, and keeps file tools inside the
 * scout folder. It works by allowlist:
 *
 * - `gh` may run only the `pr`, `issue` and `auth status` commands the skill
 *   uses, against this repository, and `gh pr review` only as a comment.
 * - `git push` must name `origin` and scout branches only
 *   (`feature/scout-…`, `fix/scout-…`, `chore/scout-watchlist-…`), with no
 *   force, delete or mirror options.
 * - File tools may write only in the clone and the run folders, and read only
 *   in the scout folder and this run's saved tool outputs, after symlinks
 *   are resolved.
 *
 * It reads the whole Bash command text, so `git -C <path> push`, full paths
 * to `git` or `gh`, and chained commands are caught too. It is a guard
 * against mistakes and naive prompt injection, not a sandbox: the OS sandbox
 * (settings.json) limits what commands can read and write.
 *
 * Usage (as a hook): node guard.ts   (hook JSON on stdin; exit 2 blocks)
 */
import { lstatSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export type ToolCall = {
  tool_name?: unknown;
  tool_input?: unknown;
  cwd?: unknown;
};

export type GuardPaths = {
  /** The scout home folder, for example ~/.dondeteveo-scout. */
  scoutHome: string;
  /**
   * Claude Code's folder for this session's project, where it saves large
   * tool outputs (`<session>/tool-results/`); reads there are allowed.
   */
  claudeProjectDir?: string;
  /**
   * Variables the guard may expand in gh file arguments, as exported by the
   * runner (RUN_DIR, REPO_ROOT).
   */
  vars?: Readonly<Record<string, string>>;
};

export const REPOSITORY = "josescgar/dondeteveo";

/** Branch names a scout run may push. */
export const SCOUT_BRANCH =
  /^(?:(?:feature|fix)\/scout-[a-z0-9][a-z0-9.-]*|chore\/scout-watchlist-[a-z0-9][a-z0-9-]*)$/;

/** Claude Code's project folder for a working directory (~/.claude/projects/<key>). */
export const claudeProjectDirFor = (home: string, workingDir: string): string =>
  path.join(
    home,
    ".claude",
    "projects",
    workingDir.replace(/[^A-Za-z0-9]/g, "-"),
  );

const FILE_WRITE_TOOLS = new Set([
  "Write",
  "Edit",
  "MultiEdit",
  "NotebookEdit",
]);
const FILE_READ_TOOLS = new Set(["Read", "Glob", "Grep"]);

/** Folder names a file tool may never write into, wherever they are. */
const PROTECTED_SEGMENTS = new Set([".git", ".github", ".claude", ".husky"]);

/** Patterns refused anywhere in a Bash command. */
const BLOCKED_COMMANDS: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /\bsecurity\s+(find|dump|export|unlock|set)/,
    "keychain access is not allowed",
  ],
  [/(^|[\s;&|(`])claude(\s|$)/, "the scout run never starts Claude Code"],
  [
    /\$\{?GH_TOKEN\b|\bprintenv\b|(^|[;&|(]\s*)(env|export|set|declare\s+-x)\s*($|[;&|)])/,
    "the run never reads or prints its token or environment",
  ],
  [
    /\b(GIT_[A-Z_]+|RUN_DIR|REPO_ROOT|SCOUT_HOME|HOME|GH_CONFIG_DIR)=/,
    "the run never sets git, scout or home variables",
  ],
  [/(^|[\s;&|(`])eval\s/, "`eval` is not allowed in the scout run"],
  [
    /\bREPO=(?!["']?josescgar\/dondeteveo["']?(?=[\s;&|)]|$))/,
    "REPO may only be set to josescgar/dondeteveo",
  ],
];

/**
 * The repository, written out or as `$REPO`: the skill sets
 * `REPO=josescgar/dondeteveo`, and setting it to anything else is refused.
 */
const isRepository = (value: string | undefined): boolean =>
  value === REPOSITORY || value === "$REPO" || value === "${REPO}";

/** gh commands the skill uses, by command group. */
const GH_ALLOWED: Readonly<Record<string, ReadonlySet<string>>> = {
  pr: new Set([
    "list",
    "view",
    "create",
    "edit",
    "comment",
    "review",
    "diff",
    "checks",
  ]),
  issue: new Set(["list", "view", "create", "comment"]),
  auth: new Set(["status"]),
  label: new Set(["list"]),
};
/** Options refused anywhere in an allowed gh command. */
const GH_BLOCKED_OPTIONS =
  /^(--approve|-a|--request-changes|-r|--add-reviewer|--remove-reviewer|--add-assignee|--remove-assignee|--delete-branch|--admin|--auto|--hostname|-h)(=.*)?$/;

/** git options allowed before the subcommand; the second set takes a value. */
const GIT_GLOBAL_OPTIONS = new Set([
  "--no-pager",
  "-P",
  "--no-optional-locks",
  "--version",
]);
const GIT_GLOBAL_OPTIONS_WITH_VALUE = new Set([
  "-C",
  "--git-dir",
  "--work-tree",
]);
const GIT_BLOCKED_SUBCOMMANDS = new Set([
  "credential",
  "credential-store",
  "credential-cache",
  "filter-branch",
  "filter-repo",
  "send-email",
  "daemon",
]);
const GIT_CONFIG_READ_FLAGS = new Set([
  "--get",
  "--get-all",
  "--get-regexp",
  "--list",
  "-l",
]);
const GIT_PUSH_OPTIONS = new Set([
  "-u",
  "--set-upstream",
  "-q",
  "--quiet",
  "-v",
  "--verbose",
  "--porcelain",
  "-n",
  "--dry-run",
  "--no-verify",
  "--progress",
  "--no-progress",
]);
/** A command may start with these variables (paths the runner exports). */
const ALLOWED_COMMAND_VARIABLE =
  /^\$(?:RUN_DIR|REPO_ROOT|\{RUN_DIR\}|\{REPO_ROOT\})\//;

const isInside = (child: string, parent: string): boolean => {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
};

/**
 * Resolves symlinks in a path, including dangling ones. For a path that does
 * not exist yet, resolves its nearest existing ancestor and appends the rest.
 */
export const realPath = (target: string, depth = 0): string => {
  const absolute = path.resolve(target);
  let existing = absolute;
  const rest: string[] = [];
  for (;;) {
    try {
      return path.join(realpathSync(existing), ...rest);
    } catch {
      if (depth < 40 && isSymlink(existing)) {
        const link = path.resolve(
          path.dirname(existing),
          readlinkSync(existing),
        );
        return realPath(path.join(link, ...rest), depth + 1);
      }
      const parent = path.dirname(existing);
      if (parent === existing) return absolute;
      rest.unshift(path.basename(existing));
      existing = parent;
    }
  }
};

const isSymlink = (target: string): boolean => {
  try {
    return lstatSync(target).isSymbolicLink();
  } catch {
    return false;
  }
};

const isInsideReal = (target: string, parent: string): boolean =>
  isInside(realPath(target), realPath(parent));

const isToolResult = (target: string, paths: GuardPaths): boolean => {
  if (paths.claudeProjectDir === undefined) return false;
  const real = realPath(target);
  const project = realPath(paths.claudeProjectDir);
  return (
    isInside(real, project) &&
    path.relative(project, real).split(path.sep)[1] === "tool-results"
  );
};

/** Splits a shell command into rough segments at separators and substitutions. */
/**
 * Splits a shell command into rough segments at separators (`;`, `&&`, `||`,
 * `|`, newlines, parentheses) and command substitutions. Separators inside
 * single quotes do not split; inside double quotes only `$(` and backticks do.
 */
const segmentsOf = (command: string): string[] => {
  const segments: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  const cut = () => {
    segments.push(current);
    current = "";
  };
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index];
    if (quote === "'") {
      if (char === "'") quote = null;
      current += char;
    } else if (char === "\\") {
      current += char + (command[index + 1] ?? "");
      index += 1;
    } else if (quote === '"') {
      if (char === '"') quote = null;
      if (char === "`" || (char === "$" && command[index + 1] === "(")) cut();
      else current += char;
    } else if (char === "'" || char === '"') {
      quote = char;
      current += char;
    } else if (/[;|&\n()`]/.test(char)) {
      const pair = char + (command[index + 1] ?? "");
      if (char === "&" && pair !== "&&") {
        current += char;
      } else {
        if (pair === "&&" || pair === "||") index += 1;
        cut();
      }
    } else {
      current += char;
    }
  }
  cut();
  return segments.map((segment) => segment.trim()).filter(Boolean);
};

/** Whitespace-separated words with quotes and backslashes removed. */
const tokensOf = (segment: string): string[] =>
  segment
    .split(/\s+/)
    .map((token) => token.replace(/['"\\]/g, ""))
    .filter(Boolean);

const isAssignment = (token: string): boolean =>
  /^[A-Za-z_][A-Za-z0-9_]*=/.test(token);

/** Drops shell redirections (`2>&1`, `> file`, `<file`) from a token list. */
const withoutRedirections = (tokens: string[]): string[] => {
  const kept: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (/^\d*(>>?|<|&>)(&\d+)?$/.test(token)) {
      if (!/&\d+$/.test(token)) index += 1;
      continue;
    }
    if (/^\d*(>>?|<|&>)/.test(token)) continue;
    kept.push(token);
  }
  return kept;
};

const isScoutRef = (ref: string): boolean =>
  SCOUT_BRANCH.test(ref.replace(/^refs\/heads\//, ""));

const checkPush = (args: string[]): string | null => {
  const positionals: string[] = [];
  for (const arg of args) {
    if (arg.startsWith("-")) {
      if (!GIT_PUSH_OPTIONS.has(arg)) {
        return `\`git push ${arg}\` is not allowed: no force, delete, mirror or tag pushes`;
      }
    } else {
      positionals.push(arg);
    }
  }
  const [remote, ...refspecs] = positionals;
  if (remote !== "origin" || refspecs.length === 0) {
    return "`git push` must name origin and the scout branch to push";
  }
  for (const refspec of refspecs) {
    const parts = refspec.split(":");
    const valid =
      (parts.length === 1 && isScoutRef(parts[0])) ||
      (parts.length === 2 &&
        parts[0] !== "" &&
        !parts[0].startsWith("+") &&
        isScoutRef(parts[1]));
    if (!valid) {
      return `the scout run may push only its own scout branches, not \`${refspec}\``;
    }
  }
  return null;
};

const checkGit = (before: string[], tokens: string[]): string | null => {
  if (before.some(isAssignment)) {
    return "git may not run with environment variables set on the command";
  }
  let index = 0;
  while (index < tokens.length && tokens[index].startsWith("-")) {
    const token = tokens[index];
    const name = token.split("=")[0];
    if (GIT_GLOBAL_OPTIONS.has(token)) {
      index += 1;
    } else if (GIT_GLOBAL_OPTIONS_WITH_VALUE.has(name)) {
      index += token.includes("=") ? 1 : 2;
    } else {
      return `\`git ${token}\` is not allowed in the scout run`;
    }
  }
  const subcommand = tokens[index];
  const args = tokens.slice(index + 1);
  if (!subcommand) return null;
  if (GIT_BLOCKED_SUBCOMMANDS.has(subcommand)) {
    return `\`git ${subcommand}\` is not allowed in the scout run`;
  }
  if (
    subcommand === "config" &&
    !args.some((arg) => GIT_CONFIG_READ_FLAGS.has(arg))
  ) {
    return "the scout run never changes git config";
  }
  if (
    subcommand === "remote" &&
    ["add", "set-url", "rename", "remove", "rm"].includes(args[0] ?? "")
  ) {
    return "the scout run never changes git remotes";
  }
  if (subcommand === "push") return checkPush(args);
  return null;
};

/** Expands $NAME and ${NAME} for the variables the runner exports; null for any other. */
const expandVars = (
  value: string,
  vars: Readonly<Record<string, string>>,
): string | null => {
  let unknown = false;
  const expanded = value.replace(
    /\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g,
    (_match, braced: string | undefined, bare: string | undefined) => {
      const replacement = vars[braced ?? bare ?? ""];
      if (replacement === undefined) unknown = true;
      return replacement ?? "";
    },
  );
  return unknown || expanded.includes("$") ? null : expanded;
};

const checkGhFileArgs = (
  tokens: string[],
  paths: GuardPaths,
  cwd: string,
): string | null => {
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    let value: string | undefined;
    if (token === "--body-file" || token === "-F" || token === "--input") {
      value = tokens[index + 1];
    } else if (
      token.startsWith("--body-file=") ||
      token.startsWith("--input=")
    ) {
      value = token.slice(token.indexOf("=") + 1);
    }
    if (value === undefined || value === "-") continue;
    const expanded = value.startsWith("~")
      ? null
      : expandVars(value, paths.vars ?? {});
    if (expanded === null) {
      return "gh file arguments must be plain paths (or $RUN_DIR/…) inside the scout folder";
    }
    if (!isInsideReal(path.resolve(cwd, expanded), paths.scoutHome)) {
      return "gh may only read body files from inside the scout folder";
    }
  }
  return null;
};

const checkGh = (
  before: string[],
  tokens: string[],
  paths: GuardPaths,
  cwd: string,
): string | null => {
  if (before.some(isAssignment)) {
    return "gh may not run with environment variables set on the command";
  }
  const isOtherRepo = (token: string, next: string | undefined): boolean =>
    ((token === "-R" || token === "--repo") && !isRepository(next)) ||
    (token.startsWith("--repo=") &&
      !isRepository(token.slice("--repo=".length)));

  let index = 0;
  const words: string[] = [];
  while (index < tokens.length && words.length < 2) {
    const token = tokens[index];
    if (isOtherRepo(token, tokens[index + 1])) {
      return `gh may only act on ${REPOSITORY}`;
    }
    if (token === "-R" || token === "--repo") {
      index += 2;
    } else if (token.startsWith("--repo=")) {
      index += 1;
    } else if (token === "--version" && words.length === 0) {
      return null;
    } else if (token.startsWith("-")) {
      return `\`gh ${[...words, token].join(" ")}\` is not allowed in the scout run`;
    } else {
      words.push(token);
      index += 1;
    }
  }
  const [group, subcommand] = words;
  if (!group || !subcommand || !GH_ALLOWED[group]?.has(subcommand)) {
    return `\`gh ${words.join(" ")}\` is outside what the scout run needs`;
  }
  const rest = tokens.slice(index);
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (GH_BLOCKED_OPTIONS.test(token)) {
      return `\`gh ${group} ${subcommand} ${token.split("=")[0]}\` is not allowed in the scout run`;
    }
    if (isOtherRepo(token, rest[i + 1])) {
      return `gh may only act on ${REPOSITORY}`;
    }
    const base =
      token === "--base" || token === "-B"
        ? rest[i + 1]
        : token.startsWith("--base=")
          ? token.slice("--base=".length)
          : undefined;
    if (base !== undefined && (subcommand !== "create" || base !== "main")) {
      return "scout PRs are opened against main and their base is never changed";
    }
  }
  if (
    group === "pr" &&
    subcommand === "review" &&
    !rest.some((token) => token === "--comment" || token === "-c")
  ) {
    return "the scout run only posts COMMENT reviews (`gh pr review --comment`)";
  }
  return checkGhFileArgs(rest, paths, cwd);
};

/** Returns why a Bash command is blocked, or null when it may run. */
export const checkCommand = (
  command: string,
  paths: GuardPaths,
  cwd: string,
): string | null => {
  for (const [pattern, reason] of BLOCKED_COMMANDS) {
    if (pattern.test(command)) return reason;
  }
  for (const segment of segmentsOf(command)) {
    const tokens = withoutRedirections(tokensOf(segment));
    const first = tokens.find((token) => !isAssignment(token));
    if (
      first !== undefined &&
      first.startsWith("$") &&
      !ALLOWED_COMMAND_VARIABLE.test(first)
    ) {
      return "commands named by a variable are not allowed in the scout run";
    }
    for (let index = 0; index < tokens.length; index += 1) {
      const name = path.basename(tokens[index]);
      if (name !== "git" && name !== "gh") continue;
      const before = tokens.slice(0, index);
      const after = tokens.slice(index + 1);
      const reason =
        name === "git"
          ? checkGit(before, after)
          : checkGh(before, after, paths, cwd);
      if (reason) return reason;
    }
  }
  return null;
};

const stringField = (
  input: Record<string, unknown>,
  ...keys: string[]
): string | undefined => {
  for (const key of keys) {
    const value = input[key];
    if (typeof value === "string" && value !== "") return value;
  }
  return undefined;
};

/** The fixed folder a glob pattern starts from (the part before any wildcard). */
const globBase = (pattern: string): string => {
  const fixed: string[] = [];
  for (const part of pattern.split("/")) {
    if (/[*?[\]{}]/.test(part)) break;
    fixed.push(part);
  }
  if (fixed.length === 1 && fixed[0] === "") return "/";
  return fixed.join("/") || ".";
};

const hasProtectedSegment = (target: string): boolean =>
  target.split(path.sep).some((segment) => PROTECTED_SEGMENTS.has(segment));

/** Returns why a tool call is blocked, or null when it may run. */
export const checkToolCall = (
  call: ToolCall,
  paths: GuardPaths,
): string | null => {
  const tool = typeof call.tool_name === "string" ? call.tool_name : "";
  const input =
    call.tool_input && typeof call.tool_input === "object"
      ? (call.tool_input as Record<string, unknown>)
      : {};
  const cwd =
    typeof call.cwd === "string" && call.cwd !== ""
      ? call.cwd
      : paths.scoutHome;

  if (tool === "Bash") {
    const command = stringField(input, "command");
    return command === undefined
      ? "empty Bash command"
      : checkCommand(command, paths, cwd);
  }

  if (FILE_WRITE_TOOLS.has(tool)) {
    const target = stringField(input, "file_path", "notebook_path");
    if (!target) return `${tool} without a file path`;
    const resolved = path.resolve(cwd, target);
    if (
      !isInsideReal(resolved, path.join(paths.scoutHome, "repo")) &&
      !isInsideReal(resolved, path.join(paths.scoutHome, "runs"))
    ) {
      return "file changes are allowed only in the scout clone and run folders";
    }
    if (
      hasProtectedSegment(resolved) ||
      hasProtectedSegment(realPath(resolved))
    ) {
      return "file tools may not change .git, .github, .claude or .husky";
    }
    return null;
  }

  if (FILE_READ_TOOLS.has(tool)) {
    const base = path.resolve(
      cwd,
      stringField(input, "file_path", "path") ?? ".",
    );
    const targets = [base];
    const pattern = stringField(input, "pattern");
    if (tool === "Glob" && pattern !== undefined) {
      if (pattern.startsWith("~") || pattern.split("/").includes("..")) {
        return "glob patterns may not leave the search folder";
      }
      targets.push(path.resolve(base, globBase(pattern)));
    }
    for (const resolved of targets) {
      if (
        !isInsideReal(resolved, paths.scoutHome) &&
        !isToolResult(resolved, paths)
      ) {
        return "reads are allowed only inside the scout folder";
      }
    }
    return null;
  }

  return null;
};

const main = (): number => {
  const scoutHome = process.env.SCOUT_HOME;
  if (!scoutHome || !path.isAbsolute(scoutHome)) {
    console.error(
      "scout guard: SCOUT_HOME is not set; refusing every tool call",
    );
    return 2;
  }
  let call: ToolCall;
  try {
    call = JSON.parse(readFileSync(0, "utf8")) as ToolCall;
  } catch {
    console.error("scout guard: unreadable hook input; refusing");
    return 2;
  }
  const vars: Record<string, string> = {};
  for (const name of ["RUN_DIR", "REPO_ROOT"]) {
    const value = process.env[name];
    if (value && path.isAbsolute(value)) vars[name] = value;
  }
  const reason = checkToolCall(call, {
    scoutHome,
    claudeProjectDir: claudeProjectDirFor(
      os.homedir(),
      path.join(scoutHome, "repo"),
    ),
    vars,
  });
  if (reason) {
    console.error(`Blocked by the scout-races guard: ${reason}.`);
    return 2;
  }
  return 0;
};

if (import.meta.main) {
  process.exitCode = main();
}
