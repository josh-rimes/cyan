# Optional Local Pre-commit Hook

This is an opt-in recipe; Cyan does not install or enable Git hooks. It uses the [pre-commit framework](https://pre-commit.com/) to run `cyan build` when the default source file or a local snippet is staged.

Pin Cyan as a development dependency so everyone uses the same CLI release and bundled snippets. In the project that uses Cyan, run:

```bash
npm install --save-dev --save-exact cyan-cli@1.1.0
```

Commit the resulting `package.json` and lockfile. Add this script to that project's `package.json`:

```json
{
  "scripts": {
    "cyan:build": "cyan build .gitlab-ci.cyan.yml"
  }
}
```

Create `.pre-commit-config.yaml` in the project:

```yaml
repos:
  - repo: local
    hooks:
      - id: cyan-build
        name: Build GitLab CI configuration with Cyan
        entry: npm run cyan:build
        language: system
        files: '^(?:\.gitlab-ci\.cyan\.yml|cyan-snippets/)'
        pass_filenames: false
```

Install `pipx` and the pre-commit framework. In Windows Command Prompt:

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

The commands above use npm and work in Command Prompt, Linux, and macOS. Run `npm run cyan:build` once and stage `.gitlab-ci.yml` so the generated output is tracked. When a later build changes this tracked output, pre-commit reports the modification and stops that commit; stage `.gitlab-ci.yml` and retry. It does not stage the generated file automatically.

The default trigger is the root `.gitlab-ci.cyan.yml` and files under `cyan-snippets/`; the generated output is `.gitlab-ci.yml` in the same directory. If you use a different source name or location, update the build script and `files` pattern. If you use `-o`, update the build script and stage the custom output path instead.

`cyan build` reads the source from the working tree, not directly from Git's index. Outside pre-commit's temporary stash, a partially staged source (`git add -p`) can make output reflect content that is not staged with it. pre-commit temporarily stashes unstaged changes while running hooks, which mitigates this in its normal flow; Cyan itself is not index-aware, so avoid partial staging and stage source and generated output together. Hooks are a local convenience, not enforcement: `git commit --no-verify` bypasses them.
