# PR draft for e2e-inc/e2e (not pushed, not opened)

- Branch in my local clone: `docs/windows-command-cmd-shims` (one commit on top of `7cbd02f`)
- Diff: [change.diff](change.diff) (3 files, 12 lines added)
- Type: `docs:`. CONTRIBUTING.md asks for a linked issue only for fix/chore/test/perf/ci/build/revert PRs,
  so a docs PR can go without one. It is still better to open issue Draft 1 from `../ISSUE_DRAFTS.md` first
  and link it, because the maintainers may prefer a code fix.
- Before opening: rewrite the text below in your own words. CONTRIBUTING.md says to write the description
  yourself and keep it short (at most 180 words outside code and folds).

---

**Title:** `docs: say why app.command cannot spawn npm on native Windows`

## Why

On native Windows, `app.command` with `executable: 'npm'` (the pattern from the quickstart and `e2e init`)
fails with `spawn npm ENOENT`, and `'npm.cmd'` fails with `spawn EINVAL`. The reference says the executable is
"never shell-interpreted", but not what that means on Windows, so the error is hard to understand.

## What

- `docs/reference/config.mdx` (`command`): a short note under the "never shell-interpreted" bullet: `npm`,
  `npx` and `pnpm` are usually `.cmd` scripts on Windows, the two errors you get, and the workaround
  (`executable: 'node'` with the server script, or WSL).
- The same note in `skills/e2e/references/setup.md`, so coding agents do not write `executable: 'pnpm'` on Windows.
  `plugins/e2e/` is regenerated with `node scripts/sync-plugin.ts`.

## Issue

Related: #<issue from Draft 1>. Docs-only; a code fix (map the sync `EINVAL` throw to `APP_UNREACHABLE`
with a hint) can follow there.

## Verified

Ran it locally: yes (the docs checks that run without `pnpm install`).

- Reproduced both errors and the workaround with e2e 0.26.1 on Windows 10, Node 24.18.0.
- `check-docs-translations`, `check-docs-examples`, `check-docs-package-managers`, `check-docs-logos`,
  `sync-plugin --check`, `sync-mcp-server --check`, `git diff --check`: all pass.
- Not run: `check-docs-mdx`, `check-docs-anchors`, `check-docs-versions` (need `pnpm install`; pnpm was broken on my machine).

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
```

</details>

## Checklist

- [ ] Changeset: CONTRIBUTING.md says docs changes need none. The `e2e` npm package also ships `skills/`
      (`packages/e2e/package.json` "files"), so ask in the PR whether the skill line needs a `patch`
      changeset, or drop the skill change and keep the PR docs-only.
- [x] Docs updated: `docs/reference/config.mdx` and `skills/e2e/`.
