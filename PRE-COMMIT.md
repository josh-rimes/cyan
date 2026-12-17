# Optional Local Pre-commit Hook

Hook installation is opt-in. Cyan never installs a Git hook automatically.

## Cyan-managed hook

Install Cyan as an exact development dependency so the hook uses the project's pinned CLI release and bundled snippets:

```bash
npm install --save-dev --save-exact cyan-cli@1.1.0
```

Commit the resulting `package.json` and lockfile, then install the hook from the project root:

```cmd
npm exec -- cyan hook install
```

This command works in Windows Command Prompt, Linux, and macOS. It installs a `pre-commit` hook in this repository's configured Git hooks directory. It refuses to overwrite an existing hook; if another hook manager already owns `pre-commit`, use that manager's configuration below instead.

The hook runs only when `.gitlab-ci.cyan.yml` or a file under `cyan-snippets/` is staged. It builds the default source to `.gitlab-ci.yml`. Generate and stage that output once before relying on the hook:

```bash
npm exec -- cyan build .gitlab-ci.cyan.yml
git add .gitlab-ci.yml
```

If a later build changes `.gitlab-ci.yml`, the hook stops the commit and asks you to stage the generated file and retry. The hook reads the working-tree source, not the index; partially staging the source with `git add -p` can make generated output disagree with the staged source. Stage the source and output together. The hook is a local convenience, not enforcement: `git commit --no-verify` bypasses it.

The built-in hook supports only the default root source and output paths. If you use a custom source or `-o` output path, use the pre-commit framework recipe and update its script and file pattern.

## Using the pre-commit framework instead

If you already use the [pre-commit framework](https://pre-commit.com/), add this to `.pre-commit-config.yaml`:

```yaml
repos:
  - repo: local
    hooks:
      - id: cyan-build
        name: Build GitLab CI configuration with Cyan
        entry: npm exec -- cyan build .gitlab-ci.cyan.yml
        language: system
        files: '^(?:\.gitlab-ci\.cyan\.yml|cyan-snippets/)'
        pass_filenames: false
```

Install `pipx` and pre-commit. In Windows Command Prompt:

```cmd
py -m pip install --user pipx
py -m pipx ensurepath
```

Open a new Command Prompt, then run:

```cmd
pipx install pre-commit
pre-commit install
```

On Linux or macOS, install `pipx` using its [installation instructions](https://pipx.pypa.io/stable/installation/), then run:

```bash
pipx install pre-commit
pre-commit install
```

Run the build once and stage `.gitlab-ci.yml` so the generated output is tracked. When a later build changes the output, pre-commit reports the modification and stops that commit; stage `.gitlab-ci.yml` and retry.

Unlike Cyan's built-in hook, pre-commit temporarily stashes unstaged changes while hooks run. This mitigates partial-staging risk, but Cyan still reads the working tree rather than the index; avoid partially staging the source with `git add -p`.

For a custom source name or location, update the command and `files` pattern. If you use `-o`, update the command and stage the custom output path instead.
