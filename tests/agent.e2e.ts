// Natural-language tests. They call an LLM, so they need a key.
// Without AI_GATEWAY_API_KEY they are SKIPPED (this is the pattern from e2e's own examples).
// The fixed-step tests in the other files do not need any key.
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

const skip = process.env.AI_GATEWAY_API_KEY ? false : 'set AI_GATEWAY_API_KEY to run agent tests';

test('agent buys the Starter pack and pays successfully', { skip }, async ({ app, agent, screen }) => {
  await app.open('/pricing');
  await agent.act('buy the {pack} of credits and finish the sandbox payment successfully', {
    params: { pack: 'Starter pack' },
  });
  // A normal locator check after the agent step. e2e's docs say this lets it save the steps in .e2e/cache,
  // so later runs can replay them without calling the model. (Not tried: I had no key.)
  await expect(screen.getByRole('status')).toContainText('Payment successful');
  await agent.assert('the page says the payment worked and 50 credits were added');
});

test('agent checks the crop result page', { skip }, async ({ app, agent, screen }) => {
  await app.open('/');
  // File pickers are a poor job for an agent, so we upload with a locator and let the agent judge the result.
  await screen.getByLabel('Shipping label file').setInputFiles('fixtures/demo-label-DEMO-0002.png');
  await screen.getByRole('button', 'Upload label').click();
  await agent.waitFor('the crop result is shown and no spinner is visible');
  await agent.assert('the page shows a 4x6 crop preview, the order DEMO-0002 and a download button');
});
