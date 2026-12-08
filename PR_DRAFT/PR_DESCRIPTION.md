# PR draft for e2e-inc/e2e

**Sent as [e2e-inc/e2e#2814](https://github.com/e2e-inc/e2e/pull/2814).** The final PR changes only `docs/reference/config.mdx`
(I dropped the skill copies to keep it small). The notes below are my working draft.

- Branch in my local clone: `docs/windows-command-cmd-shims` (one commit on top of `7cbd02f`)
  (The clone is in a temp folder. If it is gone, re-clone at `7cbd02f` and run `git apply change.diff`.)
- Diff: [change.diff](change.diff) (3 files, 14 lines added)
- Type: `docs:`. CONTRIBUTING.md does not need a linked issue for docs PRs.
  Still, open issue Draft 1 (in `../ISSUE_DRAFTS.md`) first and link it. The maintainers may prefer a code fix.
- The clone also has an uncommitted change to `pnpm-lock.yaml` (from a `pnpm install` that did not finish).
  It is not part of the commit or of change.diff. Before opening the PR, run `git checkout pnpm-lock.yaml` in the clone.
- Changeset question: CONTRIBUTING.md says docs changes need none. But the `e2e` npm package also ships `skills/`
  (`packages/e2e/package.json` "files"). So ask in the PR if the skill change needs a `patch` changeset,
  or drop the skill change and keep the PR docs-only.
- Before opening: rewrite the text below in your own words. CONTRIBUTING.md says to write the description
  yourself and keep it short (at most 180 words outside code and folds).

---

**Title:** `docs: say why app.command cannot spawn npm on native Windows`

## Why

On native Windows, `executable: 'npm'` (the quickstart and `e2e init` pattern) fails with `spawn npm ENOENT`,
and `'npm.cmd'` with `spawn EINVAL`. The reference says "never shell-interpreted" but not what that means on Windows.

## What

- `docs/reference/config.mdx`: a note under that bullet: `npm`, `npx` and `pnpm` are `.cmd` scripts on Windows,
  the two errors, and the workaround (`executable: 'node'`, or WSL).
- The same, shorter, in `skills/e2e/references/setup.md` (plugin copy synced with `scripts/sync-plugin.ts`).

## Issue

Related: #<issue from Draft 1>. A code fix (map the `EINVAL` throw to `APP_UNREACHABLE`) can follow there.

## Verified

Reproduced both errors and the workaround on Windows 10, Node 24.18.0, e2e 0.26.1. The docs checks that run without `pnpm install` pass (list in the fold).

<details>
<summary>Commands and output</summary>

```
$ REPRO_EXE=npm node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
 ERROR  infrastructure error APP_UNREACHABLE
target "web" command failed to start: spawn npm ENOENT            (exit 3)

$ REPRO_EXE=npm.cmd node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
 ERROR  test error ERROR
spawn EINVAL                                                     (exit 1)

$ REPRO_EXE=node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
      Tests  1 passed (1)                                         (exit 0)

$ cd docs && node ../scripts/check-docs-translations.ts   # exit 0
$ cd docs && node ../scripts/check-docs-examples.ts       # exit 0
$ cd docs && node ../scripts/check-docs-package-managers.ts  # exit 0
$ cd docs && node ../scripts/check-docs-logos.ts          # exit 0
$ node scripts/sync-plugin.ts --check                     # e2e plugin: checked 26 generated files
$ node scripts/sync-mcp-server.ts --check                 # MCP server entry: checked io.github.e2e-inc/e2e@0.26.1
$ git diff --check                                       # exit 0
```

Not run: `check-docs-mdx`, `check-docs-anchors`, `check-docs-versions`. They need `pnpm install`, which did not finish on my machine.

</details>

## Checklist

- [ ] Changeset: none for docs. Does the skill change need a `patch` changeset?
- [x] Docs updated.
