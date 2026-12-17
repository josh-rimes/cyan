import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { isAbsolute, resolve } from "node:path";

export type HookInstallResult =
  | { ok: true; hookPath: string }
  | { ok: false; error: string };

const HOOK_SCRIPT = `#!/bin/sh

repo_root=$(git rev-parse --show-toplevel) || {
  echo "Cyan hook: unable to locate the repository root." >&2
  exit 1
}
cd "$repo_root" || exit 1

git diff --cached --quiet -- .gitlab-ci.cyan.yml cyan-snippets/
diff_status=$?
if [ "$diff_status" -eq 0 ]; then
  exit 0
fi
if [ "$diff_status" -ne 1 ]; then
  echo "Cyan hook: unable to inspect staged files." >&2
  exit "$diff_status"
fi

node "$repo_root/node_modules/cyan-cli/dist/cli.js" build "$repo_root/.gitlab-ci.cyan.yml"
build_status=$?
if [ "$build_status" -ne 0 ]; then
  exit "$build_status"
fi

if ! git ls-files --error-unmatch -- .gitlab-ci.yml >/dev/null 2>&1; then
  echo "Cyan generated .gitlab-ci.yml. Stage it with 'git add .gitlab-ci.yml' and commit again." >&2
  exit 1
fi

git diff --quiet -- .gitlab-ci.yml
diff_status=$?
if [ "$diff_status" -eq 1 ]; then
  echo "Cyan updated .gitlab-ci.yml. Stage it with 'git add .gitlab-ci.yml' and commit again." >&2
  exit 1
fi
if [ "$diff_status" -ne 0 ]; then
  echo "Cyan hook: unable to check .gitlab-ci.yml." >&2
  exit "$diff_status"
fi
`;

function runGit(args: string[], cwd: string) {
  const result = spawnSync("git", args, { cwd, encoding: "utf-8" });
  if (result.error) {
    return { status: null, stdout: "", error: result.error.message };
  }
  return {
    status: result.status,
    stdout: result.stdout.trim(),
    error: result.stderr.trim(),
  };
}

function resolveHooksDirectory(repoRoot: string): string | { error: string } {
  const configured = runGit(["config", "--path", "--get", "core.hooksPath"], repoRoot);
  if (configured.error && configured.status !== 1) {
    return { error: `Could not read core.hooksPath: ${configured.error}` };
  }
  if (configured.status === 0) {
    if (!configured.stdout) {
      return { error: "Git's core.hooksPath is empty; cannot install the hook." };
    }
    return isAbsolute(configured.stdout)
      ? configured.stdout
      : resolve(repoRoot, configured.stdout);
  }

  const gitHooksPath = runGit(["rev-parse", "--git-path", "hooks"], repoRoot);
  if (gitHooksPath.status !== 0 || !gitHooksPath.stdout) {
    return {
      error: `Could not resolve the Git hooks directory: ${
        gitHooksPath.error || "Git returned an empty path."
      }`,
    };
  }
  return isAbsolute(gitHooksPath.stdout)
    ? gitHooksPath.stdout
    : resolve(repoRoot, gitHooksPath.stdout);
}

export function runHookInstall(options: { cwd: string }): HookInstallResult {
  const root = runGit(["rev-parse", "--show-toplevel"], options.cwd);
  if (root.status !== 0 || !root.stdout) {
    return {
      ok: false,
      error: `Not inside a Git working tree${root.error ? `: ${root.error}` : "."}`,
    };
  }
  const repoRoot = root.stdout;

  const hooksDirectory = resolveHooksDirectory(repoRoot);
  if (typeof hooksDirectory !== "string") {
    return { ok: false, error: hooksDirectory.error };
  }

  const hookPath = resolve(hooksDirectory, "pre-commit");
  if (existsSync(hookPath)) {
    return {
      ok: false,
      error: `A pre-commit hook already exists at ${hookPath}. Refusing to overwrite it.`,
    };
  }

  const cliPath = resolve(repoRoot, "node_modules", "cyan-cli", "dist", "cli.js");
  if (!existsSync(cliPath)) {
    return {
      ok: false,
      error:
        "Install cyan-cli as a local project dependency before installing its Git hook.",
    };
  }

  try {
    mkdirSync(hooksDirectory, { recursive: true });
    writeFileSync(hookPath, HOOK_SCRIPT, {
      encoding: "utf-8",
      mode: 0o755,
      flag: "wx",
    });
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "EEXIST"
    ) {
      return {
        ok: false,
        error: `A pre-commit hook already exists at ${hookPath}. Refusing to overwrite it.`,
      };
    }
    return {
      ok: false,
      error: `Could not install the pre-commit hook: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }

  return { ok: true, hookPath };
}
