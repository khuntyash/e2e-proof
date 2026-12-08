import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

test('the upload page opens', async ({ app, screen }) => {
  await app.open('/');
  await expect(screen.getByRole('heading', 'Crop a shipping label')).toBeVisible();
});
