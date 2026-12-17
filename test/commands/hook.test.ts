import { afterEach, describe, expect, it } from "vitest";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { runHookInstall } from "../../src/commands/hook.js";

let tmpDir: string;

afterEach(() => {
  if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
});

function createGitRepo(): string {
  tmpDir = mkdtempSync(join(tmpdir(), "cyan-hook-"));
  execFileSync("git", ["init", "--quiet"], { cwd: tmpDir });
  return tmpDir;
}

describe("runHookInstall", () => {
  it("installs a pre-commit hook in the current Git repository", () => {
    const repoDir = createGitRepo();

    const result = runHookInstall({ cwd: repoDir });
    const hookPath = join(repoDir, ".git", "hooks", "pre-commit");

    expect(result.ok).toBe(true);
    expect(existsSync(hookPath)).toBe(true);
    expect(readFileSync(hookPath, "utf-8")).toContain(".gitlab-ci.cyan.yml");
  });

  it("refuses to overwrite an existing pre-commit hook", () => {
    const repoDir = createGitRepo();
    const hookPath = join(repoDir, ".git", "hooks", "pre-commit");
    const existingHook = "# existing hook\n";
    writeFileSync(hookPath, existingHook);

    const result = runHookInstall({ cwd: repoDir });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/pre-commit|overwrite|existing/i);
    }
    expect(readFileSync(hookPath, "utf-8")).toBe(existingHook);
  });
});
