// Buy credits -> fake sandbox payment page -> signed redirect back to the app.
// Fixed steps: only `screen` locators and `expect`. No AI model, no API key.
import { test } from '@e2e-dev/web';
import { describe, expect } from 'e2e';
import type { App, Screen } from 'e2e';
import type { Browser } from '@e2e-dev/web';

// All tests share one server and one credit balance, and they check the exact balance.
// So the tests in this file must run one after another, even with --fully-parallel.
describe.configure({ parallel: false });

// There are two "Buy credits" buttons (one per pack). We pick the one inside the Starter pack card.
// Returns the new order id, read from the sandbox page URL.
async function startStarterCheckout(app: App, screen: Screen, browser: Browser): Promise<string> {
  await app.open('/pricing');
  await screen
    .getByRole('article')
    .filter({ hasText: 'Starter pack' })
    .getByRole('button', 'Buy credits')
    .click();
  await expect(browser).toHaveURL(/\/sandbox\/pay\?order=DEMO-\d{4}$/);
  await expect(screen.getByRole('heading', 'Sandbox payment')).toBeVisible();
  await expect(screen.getByText(/^Order DEMO-\d{4}: Starter pack, 50 credits/)).toBeVisible();
  const orderId = (await browser.url()).match(/order=(DEMO-\d{4})$/)?.[1];
  expect(orderId).toBeDefined();
  return orderId!;
}

// The credit balance is a plain <span> with no test id and no role: we read it by its text.
async function readCredits(screen: Screen): Promise<number> {
  const text = await screen.getByText(/^Credits: \d+$/).textContent();
  return Number(text?.replace('Credits: ', ''));
}

async function creditsNow(app: App, screen: Screen): Promise<number> {
  await app.open('/pricing');
  return readCredits(screen);
}

test('buy credits -> sandbox success -> credits are added once', async ({ app, screen, browser }) => {
  const before = await creditsNow(app, screen);

  await startStarterCheckout(app, screen, browser);
  await screen.getByRole('button', 'Pay now (simulate success)').click();

  await expect(browser).toHaveURL(/\/pricing\/return\?order=DEMO-\d{4}&status=success&sig=[0-9a-f]{64}$/);
  await expect(screen.getByRole('status')).toHaveText(/^Payment successful\. 50 credits added for order DEMO-\d{4}\.$/);
  await expect.poll(() => readCredits(screen)).toBe(before + 50);

  // Open the same return link again (like a reload). The credits must not be added a second time.
  await browser.goto(await browser.url());
  await expect(screen.getByRole('status')).toHaveText(/^Payment successful\. The credits for order DEMO-\d{4} were already added\.$/);
  await expect.poll(() => readCredits(screen)).toBe(before + 50);
});

test('buy credits -> sandbox failure -> clear failure message, no credits', async ({ app, screen, browser }) => {
  const before = await creditsNow(app, screen);

  await startStarterCheckout(app, screen, browser);
  await screen.getByRole('button', 'Simulate failed payment').click();

  await expect(browser).toHaveURL(/\/pricing\/return\?order=DEMO-\d{4}&status=failed&sig=[0-9a-f]{64}$/);
  // Keep the alert check first: the status line is hidden by default, so toBeHidden() only means
  // something after the page has finished checking the payment.
  await expect(screen.getByRole('alert')).toHaveText(/^Payment failed for order DEMO-\d{4}\. No credits were added\.$/);
  await expect(screen.getByRole('status')).toBeHidden();
  await expect.poll(() => readCredits(screen)).toBe(before);
});

test('a tampered redirect (failed -> success) is rejected', async ({ app, screen, browser }) => {
  const before = await creditsNow(app, screen);

  await startStarterCheckout(app, screen, browser);
  await screen.getByRole('button', 'Simulate failed payment').click();
  await expect(screen.getByRole('alert')).toContainText('Payment failed');

  // A user edits the URL by hand: status=failed -> status=success, same signature.
  const realUrl = await browser.url();
  const tampered = realUrl.replace('status=failed', 'status=success');
  expect(tampered).not.toBe(realUrl);
  await browser.goto(tampered);

  await expect(screen.getByRole('alert')).toHaveText('This payment link is not valid. No credits were added.');
  await expect(screen.getByRole('status')).toBeHidden();
  await expect.poll(() => readCredits(screen)).toBe(before);
});

test('a made-up signature is rejected', async ({ app, screen, browser }) => {
  const before = await creditsNow(app, screen);

  // A real order that exists and is not paid yet, so the only thing wrong with the link is the signature.
  const orderId = await startStarterCheckout(app, screen, browser);
  await app.open(`/pricing/return?order=${orderId}&status=success&sig=${'0'.repeat(64)}`);

  await expect(screen.getByRole('alert')).toHaveText('This payment link is not valid. No credits were added.');
  await expect(screen.getByRole('status')).toBeHidden();
  await expect.poll(() => readCredits(screen)).toBe(before);
});

test('the sandbox gateway gives only one result per order', async ({ app, screen, browser }) => {
  const before = await creditsNow(app, screen);

  const orderId = await startStarterCheckout(app, screen, browser);
  await screen.getByRole('button', 'Simulate failed payment').click();
  await expect(screen.getByRole('alert')).toContainText('Payment failed');

  // Go back to the gateway for the same order and try to pay it after all.
  await app.open(`/sandbox/pay?order=${orderId}`);
  await screen.getByRole('button', 'Pay now (simulate success)').click();
  await expect(screen.getByText('This order is already closed. Start a new order.')).toBeVisible();

  expect(await creditsNow(app, screen)).toBe(before);
});
