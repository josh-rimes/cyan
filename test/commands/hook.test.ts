import { afterEach, describe, expect, it } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { runHookInstall } from "../../src/commands/hook.js";

let tmpDir: string;

afterEach(() => {
  if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
});

function createGitRepo(): string {
  tmpDir = mkdtempSync(join(tmpdir(), "cyan-hook-"));
  execFileSync("git", ["init", "--quiet"], { cwd: tmpDir });
  const cliPath = join(tmpDir, "node_modules", "cyan-cli", "dist", "cli.js");
  mkdirSync(join(tmpDir, "node_modules", "cyan-cli", "dist"), {
    recursive: true,
  });
  writeFileSync(
    cliPath,
    'require("node:fs").writeFileSync(".gitlab-ci.yml", "generated\\n");\n',
    "utf-8",
  );
  return tmpDir;
}

function commit(cwd: string) {
  return spawnSync(
    "git",
    [
      "-c",
      "user.name=Cyan Test",
      "-c",
      "user.email=cyan@example.invalid",
      "commit",
      "-m",
      "test",
    ],
    { cwd, encoding: "utf-8" },
  );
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

  it("blocks a commit until generated output is staged", () => {
    const repoDir = createGitRepo();
    const sourcePath = join(repoDir, ".gitlab-ci.cyan.yml");
    const outputPath = join(repoDir, ".gitlab-ci.yml");
    writeFileSync(sourcePath, "stages: []\n", "utf-8");
    execFileSync("git", ["add", ".gitlab-ci.cyan.yml"], { cwd: repoDir });
    const installResult = runHookInstall({ cwd: repoDir });
    expect(installResult.ok).toBe(true);

    const blockedCommit = commit(repoDir);

    expect(blockedCommit.status).not.toBe(0);
    expect(`${blockedCommit.stdout}${blockedCommit.stderr}`).toContain(
      "Stage it with 'git add .gitlab-ci.yml'",
    );
    expect(readFileSync(outputPath, "utf-8")).toBe("generated\n");

    execFileSync("git", ["add", ".gitlab-ci.yml"], { cwd: repoDir });
    expect(commit(repoDir).status).toBe(0);
  });
});
