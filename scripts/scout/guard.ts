/**
 * PreToolUse hook for scheduled scout-races runs (scripts/scout/settings.json).
 *
 * The run uses the owner's own GitHub login, which can merge and push to
 * `main`; GitHub cannot tell the two apart. This hook is what refuses the
 * GitHub actions the run must never take, and keeps file tools inside the
 * scout folder. It reads the whole Bash command text, so `git -C <path> push`
 * and chained commands are caught too.
 *
 * It is a guard against mistakes and naive prompt injection, not a sandbox:
 * the OS sandbox (settings.json) limits what commands can read and write.
 *
 * Usage (as a hook): node guard.ts   (hook JSON on stdin; exit 2 blocks)
 */
import { readFileSync } from "node:fs";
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
};

/** Claude Code's project folder for a working directory (~/.claude/projects/<key>). */
export const claudeProjectDirFor = (home: string, workingDir: string): string =>
  path.join(
    home,
    ".claude",
    "projects",
    workingDir.replace(/[^A-Za-z0-9]/g, "-"),
  );

const isToolResult = (target: string, paths: GuardPaths): boolean =>
  paths.claudeProjectDir !== undefined &&
  isInside(target, paths.claudeProjectDir) &&
  path.relative(paths.claudeProjectDir, target).split(path.sep)[1] ===
    "tool-results";

const FILE_WRITE_TOOLS = new Set([
  "Write",
  "Edit",
  "MultiEdit",
  "NotebookEdit",
]);
const FILE_READ_TOOLS = new Set(["Read", "Glob", "Grep"]);

/** Folder names a file tool may never write into, wherever they are. */
const PROTECTED_SEGMENTS = new Set([".git", ".github", ".claude", ".husky"]);

const BLOCKED_COMMANDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bgh\s+pr\s+(merge|ready)\b/, "the scout run never merges or readies PRs"],
  [
    /\bgh\s+pr\s+review\b[^\n;&|]*\s(--approve|-a|--request-changes|-r)(\s|=|$)/,
    "the scout run only posts COMMENT reviews",
  ],
  [
    /\bgh\s+(issue|pr)\s+(delete|transfer|lock|unlock)\b/,
    "the scout run never deletes, transfers or locks items",
  ],
  [/\bgh\s+auth\s+(?!status\b)\S+/, "only `gh auth status` is allowed"],
  [
    /\bgh\s+(api|repo|secret|variable|workflow|release|ssh-key|gpg-key|config|extension|alias|codespace|gist|run|cache|ruleset|org|attestation)\b/,
    "this gh command is outside what the scout run needs",
  ],
  [
    /\bsecurity\s+(find|dump|export|unlock|set)/,
    "keychain access is not allowed",
  ],
  [/(^|[\s;&|(`])claude(\s|$)/, "the scout run never starts Claude Code"],
  [
    /\$\{?GH_TOKEN\b|\bprintenv\b|(^|[;&|]\s*)env\s*($|[;&|])/,
    "the run never reads or prints its token or environment",
  ],
];

const GIT_BLOCKED_SUBCOMMANDS = new Set([
  "credential",
  "filter-branch",
  "filter-repo",
]);
const GIT_CONFIG_READ_FLAGS = new Set([
  "--get",
  "--get-all",
  "--get-regexp",
  "--list",
  "-l",
]);
const GIT_PUSH_BLOCKED_FLAGS =
  /^(--force\S*|-f|--mirror|--all|--delete|-d|--prune|--tags|--follow-tags|-[a-zA-Z]*f[a-zA-Z]*)$/;
const MAIN_REF = /(^|:)(refs\/heads\/)?main$/;

const isInside = (child: string, parent: string): boolean => {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
};

/** Splits a shell command into rough segments at separators and newlines. */
const segmentsOf = (command: string): string[] =>
  command
    .split(/&&|\|\||[;|\n]|\$\(|`/)
    .map((segment) => segment.trim())
    .filter(Boolean);

const tokensOf = (segment: string): string[] =>
  segment
    .split(/\s+/)
    .map((token) => token.replace(/^['"]|['"]$/g, ""))
    .filter(Boolean);

const checkGitSegment = (segment: string): string | null => {
  const tokens = tokensOf(segment);
  const start = tokens.indexOf("git");
  if (start === -1) return null;
  let index = start + 1;
  while (index < tokens.length) {
    const token = tokens[index];
    if (
      token === "-c" ||
      token.startsWith("-c") ||
      token.startsWith("--config-env")
    ) {
      return "`git -c` is not allowed in the scout run";
    }
    if (token === "-C" || token === "--git-dir" || token === "--work-tree") {
      index += 2;
      continue;
    }
    if (token.startsWith("-")) {
      index += 1;
      continue;
    }
    break;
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
  if (subcommand === "push") {
    for (const arg of args) {
      if (GIT_PUSH_BLOCKED_FLAGS.test(arg)) {
        return `\`git push ${arg}\` is not allowed: no force, delete, mirror or tag pushes`;
      }
      if (arg.startsWith("+") || arg.startsWith(":")) {
        return "force or delete refspecs are not allowed";
      }
      if (MAIN_REF.test(arg)) {
        return "the scout run never pushes to main";
      }
    }
  }
  return null;
};

const checkGhFileArgs = (
  segment: string,
  paths: GuardPaths,
  cwd: string,
): string | null => {
  if (!/\bgh\b/.test(segment)) return null;
  const tokens = tokensOf(segment);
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
    if (value === undefined) continue;
    if (value === "-") continue;
    if (value.startsWith("~") || value.includes("$")) {
      return "gh file arguments must be plain paths inside the scout folder";
    }
    if (!isInside(path.resolve(cwd, value), paths.scoutHome)) {
      return "gh may only read body files from inside the scout folder";
    }
  }
  return null;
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
    const reason =
      checkGitSegment(segment) ?? checkGhFileArgs(segment, paths, cwd);
    if (reason) return reason;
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
      !isInside(resolved, path.join(paths.scoutHome, "repo")) &&
      !isInside(resolved, path.join(paths.scoutHome, "runs"))
    ) {
      return "file changes are allowed only in the scout clone and run folders";
    }
    if (
      resolved
        .split(path.sep)
        .some((segment) => PROTECTED_SEGMENTS.has(segment))
    ) {
      return "file tools may not change .git, .github, .claude or .husky";
    }
    return null;
  }

  if (FILE_READ_TOOLS.has(tool)) {
    const target = stringField(input, "file_path", "path");
    const resolved = target ? path.resolve(cwd, target) : undefined;
    if (
      resolved &&
      !isInside(resolved, paths.scoutHome) &&
      !isToolResult(resolved, paths)
    ) {
      return "reads are allowed only inside the scout folder";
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
  const reason = checkToolCall(call, {
    scoutHome,
    claudeProjectDir: claudeProjectDirFor(
      os.homedir(),
      path.join(scoutHome, "repo"),
    ),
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
