# e2e proof: testing a label-cropping flow with the e2e runner

This is a small demo web app and an end-to-end test suite for it. I made it for my job application to e2e.
The tests use [e2e](https://github.com/e2e-inc/e2e) (the open-source test runner from e2e-inc), version 0.26.1.

**This is a demo, not my real product.** All data is made up: "Demo Seller", "Demo Buyer", order ids like `DEMO-0001`.
No test here ran against my live product or any real server. There is no real payment gateway, no real customer data,
and no API key in this repo.

## Why I built this

I co-built a live label-cropping tool for e-commerce sellers.
Its most important flow is: upload a label, crop it to 4x6, and download it.
I also added a credits purchase with a payment redirect, because that kind of flow is hard to test.
These flows are hard to test well: file inputs, slow servers, spinners, and redirects to another page and back.

I wanted to try the e2e runner on the same kind of flow. I did not want to use production code or real data.
So I built a new, tiny demo app from scratch that copies the *shape* of the flow, and I tested it with e2e.

While doing this I hit a few real problems on Windows. They are listed below, with the exact error text.
I reported the first one as [e2e-inc/e2e#2813](https://github.com/e2e-inc/e2e/issues/2813) and sent a small docs fix:
[e2e-inc/e2e#2814](https://github.com/e2e-inc/e2e/pull/2814). My notes and drafts are in [ISSUE_DRAFTS.md](ISSUE_DRAFTS.md) and [PR_DRAFT/](PR_DRAFT/).

## How I made this

I used Claude Code (an AI coding tool) to write the code and run the commands. I chose what to build and what to test,
I read every result, and I can explain each part. This is also how I built most of my live product.

## The demo app

Plain Node.js (`node:http`), static HTML and a little JavaScript. No framework, no dependencies.
Everything is in memory; restarting the server clears it.

| Page | What it does |
| --- | --- |
| `/` Upload | Pick a shipping-label PDF, PNG or JPG and upload it. The server checks the real file bytes (not the file name). |
| `/crop?id=...` Crop | Shows a spinner for about 1.2 s, then the file details, the original, a 4x6 preview, and a **Download 4x6 label** link. |
| `/pricing` Pricing | Two packs, each with a **Buy credits** button. |
| `/sandbox/pay` Sandbox payment | A **fake** local payment page. You choose "success" or "failed". It gives only one result per order. |
| `/pricing/return` Result | The fake gateway sends you back here with `?order=...&status=...&sig=...`. The page asks the server to check the signature before it shows anything. |

The "crop" is fake on purpose: the download is a generated one-page PDF with a 4x6 inch page size
(`/MediaBox [0 0 288 432]`). A real tool would cut the label area out of the page.

**Signed redirect.** The fake gateway signs `orderId|status` with HMAC-SHA256 and a secret called
`DEMO_SECRET` in [server.mjs](server.mjs). The secret is in the code only because this is a demo.
I sign the status too, not only the order id, so a user cannot edit `status=failed` into `status=success` in the URL.
The server compares signatures with `timingSafeEqual` (it takes the same time for any input, so nobody can guess
the signature by measuring time). It adds credits for an order only once, even if you open the success link again.

The signature only protects the redirect link. In real life the secret lives with the payment company and the app,
and the payment company decides the result. Here the fake gateway runs in the same server, so it has its own rule:
one result per order. Without that rule, anyone could ask it to sign "success" after a "failed".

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
(`agent.act`, `agent.assert`, `agent.waitFor`). They need an AI model, so they are skipped unless
`AI_GATEWAY_API_KEY` is set. I did not run them: I did not use any API key for this project.

## Test results

Command: `npm run test:e2e` (= `e2e run`). Full output: [proof/run-output.txt](proof/run-output.txt)
(I replaced my local folder path with `<project>` and the run id with `<run-id>`).

```
 Test Files  2 passed | 1 skipped (3)
      Tests  11 passed | 2 skipped (13)
   Duration  8.10s (startup 148ms)
```

11 passed, 0 failed, 2 skipped (the agent tests, no key). After the last code change I did a fresh `npm install` and ran the suite 3 times in a row
(8 Dec 2026). It passed every time. Only the last output is saved.
`npm run typecheck` also passes.

**Can the tests fail?** Yes. I changed one thing in the server at a time, ran `tests/payments.e2e.ts`, and then
put the server back. Every change made at least one test fail:

| What I broke in server.mjs | Tests that failed |
| --- | --- |
| The signature check always says "valid" | "a tampered redirect" and "a made-up signature" |
| Failed payments also add credits | "sandbox failure", "a tampered redirect", "one result per order" |
| Credits are added again on every reload | "credits are added once" |
| The fake gateway gives a second result for the same order | "one result per order" |

Output of all these runs: [proof/mutation-check-output.txt](proof/mutation-check-output.txt).

## What each test checks

Fixed-step tests (locators + `expect`, no AI model, no key). They do the same thing on every run:

| File | Test | What it checks |
| --- | --- | --- |
| upload-crop | upload a PDF label, see the 4x6 crop, download it | Uploads `fixtures/demo-label-DEMO-0001.pdf`, waits past the spinner, checks file name, size `4 x 6 in (288 x 432 pt)` and order id read from the PDF. Clicks the download link (no test id), then opens the downloaded file and checks it is a PDF with a 288 x 432 page and `Order: DEMO-0001`. |
| upload-crop | upload a PNG photo of a label and see both previews | PNG upload; original image and 4x6 canvas preview are visible; order id read from the file name. |
| upload-crop | a text file is rejected with a clear error | `not-a-label.txt` -> alert `Unsupported file type. Please upload a PDF, PNG or JPG label.`, URL stays `/`, button is enabled again. |
| upload-crop | a renamed file is still rejected | A fake `looks-like-a-label.pdf` made in the test (an in-memory buffer) is rejected, because the server checks the bytes. |
| upload-crop | clicking upload with no file asks for a file | Alert `Choose a file first.` |
| upload-crop | an unknown label id shows "not found" | `/crop?id=lbl-999999` -> alert `Label not found. Please upload it again.` |
| payments | buy credits -> sandbox success -> credits are added once | Picks the Starter card's "Buy credits", checks the gateway URL and order line, pays, checks the signed return URL (`sig` is 64 hex characters), the success message, and that the balance went up by exactly 50. Then opens the same link again: the page says the credits were already added, and the balance does not change. |
| payments | buy credits -> sandbox failure -> clear failure message, no credits | Failed payment -> alert `Payment failed for order DEMO-xxxx. No credits were added.`, no success message, balance unchanged. |
| payments | a tampered redirect (failed -> success) is rejected | Takes the real failed return URL, changes `status=failed` to `status=success`, opens it -> `This payment link is not valid. No credits were added.`, balance unchanged. |
| payments | a made-up signature is rejected | Makes a real order first, then opens a success link for it with a fake signature (64 zeros) -> rejected, balance unchanged. |
| payments | the sandbox gateway gives only one result per order | Fails a payment, goes back to the gateway for the same order and clicks "Pay now" -> `This order is already closed. Start a new order.`, balance unchanged. |

The payment tests share one server and one balance, and they check the exact balance.
So [tests/payments.e2e.ts](tests/payments.e2e.ts) says `describe.configure({ parallel: false })`:
its tests always run one after another, even with `--fully-parallel`.

Agent tests (skipped without `AI_GATEWAY_API_KEY`):

| Test | What it would do |
| --- | --- |
| agent buys the Starter pack and pays successfully | `agent.act('buy the {pack} of credits and finish the sandbox payment successfully')`, then a normal locator check, then `agent.assert(...)`. |
| agent checks the crop result page | Uploads with a locator (file pickers are a poor job for an agent), then `agent.waitFor` and `agent.assert` judge the result page. |

## What I found while using e2e

Things I hit myself, with the exact text. Setup: Windows 10 Pro 19045, Node 24.18.0, e2e 0.26.1,
@e2e-dev/web 0.17.2 (playwright-core 1.65.1), Git Bash.
Claude Code ran the commands for me, as a normal user without admin rights.
Repro config: [repro/windows/](repro/windows/). Output: [proof/windows-repro-output.txt](proof/windows-repro-output.txt).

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
   Exit code 1, which the CLI docs use for a test or setup failure. A server that cannot start should be
   exit code 3, like `APP_UNREACHABLE` above. No report is written.
   **Workaround I used:** `executable: 'node', args: ['server.mjs']`.
   Reported: [e2e-inc/e2e#2813](https://github.com/e2e-inc/e2e/issues/2813). Docs PR: [e2e-inc/e2e#2814](https://github.com/e2e-inc/e2e/pull/2814).

2. **Every test failed while the Chromium sandbox was on (the default on Windows).** Most failed with:
   ```
   ENGINE_FAILURE: navigation failed: browserContext.newPage: Target crashed
   ```
   Exit code 3. Full suite output: [proof/sandbox-on-full-suite-output.txt](proof/sandbox-on-full-suite-output.txt)
   (10 of 10 tests failed: 8 with `Target crashed`, 1 with "browser has been closed", 1 timed out).
   e2e has a helpful hint for this ("Pass web({ chromiumSandbox: false })").
   But the hint only shows for a Linux error message, so on Windows there is no hint.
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

- The quickstart says "On Windows, run inside WSL". But e2e's CI runs desktop and Electron tests on native Windows.
  Web tests also ran natively for me, with the two workarounds above.
- Docs import `test` from `'e2e'` in some pages and from `'@e2e-dev/web'` in others (the second one adds the
  typed `browser` fixture). I used `'@e2e-dev/web'` because I need `browser.waitForDownload` and `browser.url()`.
- Docs use `.tap()` and the examples use `.click()`. Both work.
- Each example's `.gitignore` says "What `npx e2e init` adds", but it misses `.e2e/timings.json` and `.e2e/ctrf.json`.
  This only matters if you copy an example folder by hand. `e2e init` adds the missing lines.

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
proof/                  saved output from the real runs (paths and run ids hidden)
ISSUE_DRAFTS.md         my issue notes (Draft 1 is filed as e2e-inc/e2e#2813)
PR_DRAFT/               my first draft of the docs change (sent as e2e-inc/e2e#2814)
```

## Limits

- The crop is fake (a generated 4x6 PDF), and the payment page is fake. This is a test target, not a product.
- Cropping does not use up credits in this demo. The credits only show the payment flow.
- The prices (₹10 and ₹20) are made up for the demo.
- `DEMO_SECRET` is in the source on purpose. A real app reads it from a secret store.
- I could not run the agent tests, because I did not use an API key.
- License: MIT (see [LICENSE](LICENSE)).
