// Buy credits -> fake sandbox payment page -> signed redirect back to the app.
// Deterministic: only `screen` locators and `expect`. No model, no API key.
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import type { App, Screen } from 'e2e';
import type { Browser } from '@e2e-dev/web';

// There are two "Buy credits" buttons (one per pack). We pick the one inside the Starter pack card.
async function startStarterCheckout(app: App, screen: Screen, browser: Browser) {
  await app.open('/pricing');
  await screen
    .getByRole('article')
    .filter({ hasText: 'Starter pack' })
    .getByRole('button', 'Buy credits')
    .click();
  await expect(browser).toHaveURL(/\/sandbox\/pay\?order=DEMO-\d{4}$/);
  await expect(screen.getByRole('heading', 'Sandbox payment')).toBeVisible();
  await expect(screen.getByText(/^Order DEMO-\d{4}: Starter pack, 50 credits/)).toBeVisible();
}

// The credit balance is a plain <span> with no test id and no role: we read it by its text.
async function readCredits(screen: Screen): Promise<number> {
  const text = await screen.getByText(/^Credits: \d+$/).textContent();
  return Number(text?.replace('Credits: ', ''));
}

test('buy credits -> sandbox success -> credits are added', async ({ app, screen, browser }) => {
  await app.open('/pricing');
  const before = await readCredits(screen);

  await startStarterCheckout(app, screen, browser);
  await screen.getByRole('button', 'Pay now (simulate success)').click();

  await expect(browser).toHaveURL(/\/pricing\/return\?order=DEMO-\d{4}&status=success&sig=[0-9a-f]{64}$/);
  await expect(screen.getByRole('status')).toHaveText(/^Payment successful\. 50 credits added for order DEMO-\d{4}\.$/);
  await expect.poll(() => readCredits(screen)).toBeGreaterThanOrEqual(before + 50);
});

test('buy credits -> sandbox failure -> clear failure message, no credits', async ({ app, screen, browser }) => {
  await startStarterCheckout(app, screen, browser);
  await screen.getByRole('button', 'Simulate failed payment').click();

  await expect(browser).toHaveURL(/\/pricing\/return\?order=DEMO-\d{4}&status=failed&sig=[0-9a-f]{64}$/);
  await expect(screen.getByRole('alert')).toHaveText(/^Payment failed for order DEMO-\d{4}\. No credits were added\.$/);
  await expect(screen.getByRole('status')).toBeHidden();
});

test('a tampered redirect (failed -> success) is rejected', async ({ app, screen, browser }) => {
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
});

test('a made-up signature is rejected', async ({ app, screen }) => {
  await app.open(`/pricing/return?order=DEMO-0001&status=success&sig=${'0'.repeat(64)}`);
  await expect(screen.getByRole('alert')).toHaveText('This payment link is not valid. No credits were added.');
  await expect(screen.getByRole('status')).toBeHidden();
});
