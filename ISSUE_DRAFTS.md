# GitHub issue drafts for e2e-inc/e2e

These are drafts. **None of them is filed.** I only wrote up problems I reproduced myself.

Before filing:

- e2e's CONTRIBUTING.md asks for a link to a **public repo that reproduces the bug**. This project can be that
  repo after it is published (see `repro/windows/`). Replace `<repro link>` below.
- Search the issues again for `ENOENT`, `npm.cmd`, `EINVAL`, `Target crashed`, `chromiumSandbox`.
- Rewrite in your own words and keep it short. The maintainers say long AI-written text may be ignored.
- Draft 2 needs one more check in a plain terminal first (see its note).

Environment for both: Windows 10 Pro 10.0.19045, Node.js 24.18.0, npm (from the Node.js installer),
e2e 0.26.1, @e2e-dev/web 0.17.2 (playwright-core 1.65.1), Git Bash and PowerShell.

---

## Draft 1: Windows: `app.command` cannot start `npm`; `npm.cmd` fails as a generic `ERROR` with exit 1

**Labels (suggested):** bug, windows

### What happens

On native Windows, an `app.command` that uses `executable: 'npm'` never starts. This is the pattern in
`docs/quickstart.mdx`, `docs/web.mdx`, the web examples, and the config that `e2e init` writes
(`packages/e2e/src/cli/init/scaffold.ts`).

`executable: 'npm.cmd'` also fails, and its error is not mapped to `APP_UNREACHABLE`: it shows as a generic
test error, the run exits 1 (the code for "a test failed"), and no report is written.

### Steps

Repro: `<repro link>`, folder `repro/windows/`.

```bash
npm install
REPRO_EXE=npm      node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
REPRO_EXE=npm.cmd  node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
REPRO_EXE=node     node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
```

The config is:

```ts
app: {
  url: 'http://127.0.0.1:0',
  command: { executable: exe, args: exe === 'node' ? ['server.mjs'] : ['run', 'start'], cwd: '../..', env: { PORT: '{port}' } },
},
```

### Expected

The server starts, like it does on macOS and Linux. Or, if this is not supported on native Windows, a clear
`APP_UNREACHABLE` message that says why (`npm` is a `.cmd` script there) and what to do (use `node`, or WSL).

### Actual

`executable: 'npm'`, exit code 3:

```
 ERROR  infrastructure error APP_UNREACHABLE
target "web" command failed to start: spawn npm ENOENT
```

`executable: 'npm.cmd'`, exit code 1, `Report  (not written)`:

```
 ERROR  test error ERROR
spawn EINVAL
```

`executable: 'node'`: passes (`Tests  1 passed (1)`).

### Notes

- `packages/core/src/run/managed-process.ts` calls `spawn(this.command.executable, args, { ... })` with no shell,
  inside `try { ... } finally { ... }`. On Windows, `npm` resolves to `npm.cmd`, which `spawn` does not find
  without a shell (async `error` event -> `ENOENT`, handled). For `npm.cmd`, recent Node.js versions throw
  `EINVAL` synchronously (they refuse `.cmd`/`.bat` without `shell: true`), and that throw is not caught there,
  so it is not turned into `APP_UNREACHABLE`.
- `docs/reference/config.mdx` says the executable is "resolved with PATH and never shell-interpreted", which is
  the reason, but the docs do not say what that means on Windows. The quickstart says "On Windows, run inside WSL".
- Possible fixes, smallest first: (a) catch the sync throw and map it to `APP_UNREACHABLE` with a Windows hint;
  (b) document it (I have a small docs change ready); (c) resolve `.cmd` shims safely on Windows. Happy to do
  whichever you prefer.

---

## Draft 2: Windows: every web test fails with `Target crashed` when `chromiumSandbox` is on, with no hint

**Labels (suggested):** bug, windows, web

> **Check before filing:** I saw this only when the commands ran inside Claude Code's shell (a normal,
> non-admin, medium-integrity user process, started from `claude.exe`). That parent process might limit
> Chromium's sandbox. Run the `REPRO_SANDBOX=on` command once in a plain PowerShell or Windows Terminal window.
> If it passes there, do not file this issue.

### What happens

With the default `web()` options on Windows (`chromiumSandbox` defaults to `true` on Windows), every test fails
when it opens a page. With `web({ chromiumSandbox: false })` the same tests pass.

### Steps

```bash
REPRO_SANDBOX=on  node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
REPRO_SANDBOX=off node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
node node_modules/e2e/dist/cli/bin.js doctor
```

### Expected

Either the test passes, or the run says the sandbox is the problem, like it already does on Linux:
"Chromium failed to launch because its sandbox cannot start on this host. Pass web({ chromiumSandbox: false }) ...".

### Actual

Exit code 3:

```
   ×  web  tests/open.e2e.ts > the upload page opens 401ms
     → navigation failed: browserContext.newPage: Target crashed
ENGINE_FAILURE: navigation failed: browserContext.newPage: Target crashed
```

`e2e doctor` reports everything fine:

```
✓ browser  [web] chromium is installed
e2e run can start here, with 1 warning
```

(the warning is only about the missing model key).

### Notes

- The hint lives in `packages/web/src/browser-connection.ts` (around line 134). It only fires when the launch
  error contains `Chromium sandboxing failed!`, which is Linux text. On Windows the browser launches and the
  renderer crashes later, at `newPage`, so the hint never shows.
- Idea: when `newPage` fails with `Target crashed` and the sandbox is on, add the same hint. Or let
  `e2e doctor` open one page, so it can catch this.
