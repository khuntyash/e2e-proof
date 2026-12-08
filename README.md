# e2e proof: testing a label-cropping flow with the e2e runner

This is a small demo web app and an end-to-end test suite for it.
The tests use [e2e](https://github.com/e2e-inc/e2e) (the open-source test runner from e2e-inc), version 0.26.1.

**All data here is made up.** "Demo Seller", "Demo Buyer", order ids like `DEMO-0001`.
There is no real payment gateway, no real customer data, and no API key in this repo.

## Why I built this

I am applying to e2e. I co-built a live label-cropping tool for e-commerce sellers.
Its most important flows are: upload a label, crop it to 4x6, download it, and buy credits through a payment redirect.
These are flows that are hard to test well: file inputs, slow servers, spinners, and redirects to another page and back.

I wanted to try the e2e runner on the same kind of flow. I did not want to use production code or real data,
so I wrote a new, tiny demo app from scratch that copies the *shape* of the flow, and tested it with e2e.

While doing this I hit a few real problems on Windows. They are listed below, with exact error text,
and written up as GitHub issue drafts in [ISSUE_DRAFTS.md](ISSUE_DRAFTS.md).
I also prepared one small docs contribution in [PR_DRAFT/](PR_DRAFT/).

## The demo app

Plain Node.js (`node:http`), static HTML and a little JavaScript. No framework, no dependencies.
Everything is in memory; restarting the server clears it.

| Page | What it does |
| --- | --- |
| `/` Upload | Pick a shipping-label PDF, PNG or JPG and upload it. The server checks the real file bytes (not the file name). |
| `/crop?id=...` Crop | Shows a spinner for about 1.2 s, then the file details, the original, a 4x6 preview, and a **Download 4x6 label** link. |
| `/pricing` Pricing | Two packs, each with a **Buy credits** button. |
| `/sandbox/pay` Sandbox payment | A **fake** local payment page. You choose "success" or "failed". |
| `/pricing/return` Result | The fake gateway sends you back here with `?order=...&status=...&sig=...`. The page asks the server to check the signature before it shows anything. |

The "crop" is fake on purpose: the download is a generated one-page PDF with a 4x6 inch page size
(`/MediaBox [0 0 288 432]`). A real tool would cut the label area out of the page.

**Signed redirect.** The fake gateway signs `orderId|status` with HMAC-SHA256 and a secret called
`DEMO_SECRET` in [server.mjs](server.mjs). The secret is in the code only because this is a demo.
I sign the status too, not only the order id, so a user cannot change `status=failed` to `status=success` in the URL.
The server compares signatures with `timingSafeEqual`, and adds credits for an order only once.

**Things that are hard for tests, on purpose:**

- a file input (`setInputFiles`), and a server-side file type check
- spinners with a real delay (upload 0.5 s, crop 1.2 s)
- a redirect round trip: app -> fake gateway -> form POST -> 303 redirect -> app
- a file download that the test opens and reads
- two buttons with the same name ("Buy credits"), so the test must pick the right card
- the credit balance in the header is a plain `<span>` with **no test id and no role**; the test finds it by its text

## How to run

You need Node.js `^22.22.3 || >=24.8.0` and npm. Nothing else: e2e downloads its own Chromium on the first run.
I ran everything on Windows 10 Pro (build 19045), Node 24.18.0, in Git Bash.

```bash
npm install
npm run test:e2e        # runs `e2e run` with telemetry off
```

Other commands:

```bash
npm start               # run the demo app by hand: http://127.0.0.1:4321
npm run doctor          # `e2e doctor`: checks Node, config, browser and model key
npm run typecheck       # TypeScript check of the config and tests
npm run fixtures        # re-create the made-up sample files in fixtures/
```

`npm run test:e2e` calls [scripts/e2e.mjs](scripts/e2e.mjs), which sets `E2E_TELEMETRY_DISABLED=1`
(e2e telemetry is on by default). The runner starts the server itself on a free port (`app.command` in
[e2e.config.ts](e2e.config.ts)), and stops it at the end.

**Agent tests.** Two tests in [tests/agent.e2e.ts](tests/agent.e2e.ts) use natural-language steps
(`agent.act`, `agent.assert`, `agent.waitFor`). They need a model, so they are skipped unless
`AI_GATEWAY_API_KEY` is set. I did not run them: I did not use any API key for this project.

## Test results

Command: `npm run test:e2e` (= `e2e run`). Full output: [proof/run-output.txt](proof/run-output.txt).

```
 Test Files  2 passed | 1 skipped (3)
      Tests  10 passed | 2 skipped (12)
   Duration  7.93s (startup 127ms)
```

10 passed, 0 failed, 2 skipped (the agent tests, no key). I ran the suite 4 times in a row; it passed every time.
`npm run typecheck` also passes.

**Can the tests fail?** Yes. I changed the server so the signature check always returns `true`, and ran
`tests/payments.e2e.ts`. The two tamper tests failed with
`ASSERTION_FAILED: expect.toHaveText failed` / `expected: text "This payment link is not valid. No credits were added."`.
Then I put the check back.

## What each test checks

Deterministic tests (locators + `expect`, no model, no key):

| File | Test | What it checks |
| --- | --- | --- |
| upload-crop | upload a PDF label, see the 4x6 crop, download it | Uploads `fixtures/demo-label-DEMO-0001.pdf`, waits past the spinner, checks file name, size `4 x 6 in (288 x 432 pt)` and order id read from the PDF. Clicks the download link (no test id), then opens the downloaded file and checks it is a PDF with a 288 x 432 page and `Order: DEMO-0001`. |
| upload-crop | upload a PNG photo of a label and see both previews | PNG upload; original image and 4x6 canvas preview are visible; order id read from the file name. |
| upload-crop | a text file is rejected with a clear error | `not-a-label.txt` -> alert `Unsupported file type. Please upload a PDF, PNG or JPG label.`, URL stays `/`, button is enabled again. |
| upload-crop | a renamed file is still rejected | A fake `looks-like-a-label.pdf` made in the test (an in-memory buffer) is rejected, because the server checks the bytes. |
| upload-crop | clicking upload with no file asks for a file | Alert `Choose a file first.` |
| upload-crop | an unknown label id shows "not found" | `/crop?id=lbl-999999` -> alert `Label not found. Please upload it again.` |
| payments | buy credits -> sandbox success -> credits are added | Picks the Starter card's "Buy credits", checks the gateway URL and order line, pays, checks the signed return URL (`sig` is 64 hex chars), the success message, and that the header balance went up by 50 or more. |
| payments | buy credits -> sandbox failure -> clear failure message, no credits | Failed payment -> alert `Payment failed for order DEMO-xxxx. No credits were added.`, no success message. |
| payments | a tampered redirect (failed -> success) is rejected | Takes the real failed return URL, changes `status=failed` to `status=success`, opens it -> `This payment link is not valid. No credits were added.` |
| payments | a made-up signature is rejected | A success URL with a fake signature (64 zeros) is rejected. |

Agent tests (skipped without `AI_GATEWAY_API_KEY`):

| Test | What it would do |
| --- | --- |
| agent buys the Starter pack and pays successfully | `agent.act('buy the {pack} of credits and finish the sandbox payment successfully')`, then a normal locator check, then `agent.assert(...)`. |
| agent checks the crop result page | Uploads with a locator (file pickers are a poor job for an agent), then `agent.waitFor` and `agent.assert` judge the result page. |

## What I found while using e2e

Things I hit myself, with the exact text. Environment for all of them: Windows 10 Pro 19045, Node 24.18.0,
e2e 0.26.1, @e2e-dev/web 0.17.2 (playwright-core 1.65.1), Git Bash. The commands ran from Claude Code's shell
(a normal, non-admin user process). Repro configs: [repro/windows/](repro/windows/), output: [proof/windows-repro-output.txt](proof/windows-repro-output.txt).

1. **`app.command` with `executable: 'npm'` fails on Windows.** This is the pattern in the quickstart, the web
   examples, and the config `e2e init` writes.
   ```
   ERROR  infrastructure error APP_UNREACHABLE
   target "web" command failed to start: spawn npm ENOENT
   ```
   Exit code 3. The runner calls `spawn()` without a shell, and on Windows `npm` is `npm.cmd`.
   With `executable: 'npm.cmd'` it is worse, because the error is not mapped to `APP_UNREACHABLE`:
   ```
   ERROR  test error ERROR
   spawn EINVAL
   ```
   Exit code 1 (which the docs use for "a test failed"), and no report is written.
   **Workaround I used:** `executable: 'node', args: ['server.mjs']`.

2. **Every test crashed while the Chromium sandbox was on (the default on Windows).**
   ```
   ENGINE_FAILURE: navigation failed: browserContext.newPage: Target crashed
   ```
   Exit code 3. e2e has a helpful hint ("Pass web({ chromiumSandbox: false })"), but it only shows when the
   error contains Linux's `Chromium sandboxing failed!` text, so on Windows there is no hint.
   `e2e doctor` says `✓ browser [web] chromium is installed` and "e2e run can start here".
   **Workaround I used:** `web({ chromiumSandbox: process.platform !== 'win32' })`.
   *Caveat:* I only saw this inside Claude Code's shell. I still need to run it once in a plain terminal
   before I file it, in case that shell is the cause.

3. **`telemetry: false` in the config fails on 0.26.1.** The docs on the website show it, and they do say
   "Available from `e2e` 0.27.0", so this was my mistake, not a bug. But the error does not say that:
   ```
   ERROR  configuration error INVALID_CONFIG (config)
   unknown config key "telemetry"
   ```
   (exit code 2). I used `E2E_TELEMETRY_DISABLED=1` instead.

Small things I noticed while reading the e2e repo (not bugs I hit):

- The docs say "On Windows, run inside WSL" in the quickstart, but desktop and Electron tests run on native
  Windows in CI, and web tests ran natively for me once I used the two workarounds above.
- Docs import `test` from `'e2e'` in some pages and from `'@e2e-dev/web'` in others (the second one adds the
  typed `browser` fixture). I used `'@e2e-dev/web'` because I need `browser.waitForDownload` and `browser.url()`.
- Docs use `.tap()` and the examples use `.click()`. Both work.
- The examples' `.gitignore` files say "What `npx e2e init` adds" but miss `.e2e/timings.json` and
  `.e2e/ctrf.json`. Inside the monorepo the root `.gitignore` covers them, and `e2e init --example` adds the
  missing lines, so this only matters if someone copies an example folder by hand.

What I liked: `setInputFiles` with an in-memory buffer, `browser.waitForDownload` that gives a real file path,
`expect` that waits by itself (no sleeps anywhere in my tests), free-port support (`url: 'http://127.0.0.1:0'`
plus `{port}`), and the `trace.md` it writes for every failed test.

## Files

```
server.mjs              demo app server (no dependencies)
lib/pdf.mjs             tiny PDF writer used by the server and the fixture script
public/                 HTML, CSS and browser JavaScript for the pages
fixtures/               made-up sample files (PDF label, PNG label, a .txt that is not a label)
scripts/make-fixtures.mjs  makes the files in fixtures/
scripts/e2e.mjs         runs the e2e CLI with telemetry off
e2e.config.ts           e2e config: web target, app command, agent model
tests/                  the e2e tests
repro/windows/          small config that reproduces the Windows problems above
proof/                  saved output from the real runs
ISSUE_DRAFTS.md         GitHub issue drafts for e2e-inc/e2e (not filed)
PR_DRAFT/               a small docs change for e2e-inc/e2e (not pushed)
```

## Limits

- The crop is fake (a generated 4x6 PDF), and the payment page is fake. This is a test target, not a product.
- `DEMO_SECRET` is in the source on purpose. A real app reads it from a secret store.
- I could not run the agent tests, because I did not use an API key.
