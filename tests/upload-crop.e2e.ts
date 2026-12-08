// Upload -> crop -> download, plus the "bad file" paths.
// Deterministic: only `screen` locators and `expect`. No model, no API key.
import { readFile } from 'node:fs/promises';
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

test('upload a PDF label, see the 4x6 crop, download it', async ({ app, screen, browser }) => {
  await app.open('/');
  await screen.getByLabel('Shipping label file').setInputFiles('fixtures/demo-label-DEMO-0001.pdf');
  await screen.getByRole('button', 'Upload label').click();

  // The crop page shows a spinner for ~1.2 s first. expect() keeps retrying until the result appears.
  await expect(browser).toHaveURL(/\/crop\?id=lbl-\d+$/);
  await expect(screen.getByRole('heading', 'Your 4x6 label is ready')).toBeVisible();
  await expect(screen.getByText('Cropping your label…')).toBeHidden();
  await expect(screen.getByText('demo-label-DEMO-0001.pdf')).toBeVisible();
  await expect(screen.getByText('4 x 6 in (288 x 432 pt)')).toBeVisible();
  await expect(screen.getByText('DEMO-0001', { exact: true })).toBeVisible(); // order id read from the PDF

  // The download link has no test id on purpose: we find it by role + visible name.
  const file = await browser.waitForDownload(() => screen.getByRole('link', 'Download 4x6 label').click());
  expect(file.suggestedFilename).toBe('demo-label-DEMO-0001-4x6.pdf');
  const pdf = await readFile(file.absolutePath, 'latin1');
  expect(pdf.startsWith('%PDF-')).toBe(true);
  expect(pdf).toContain('/MediaBox [0 0 288 432]'); // 4 x 6 inches at 72 points per inch
  expect(pdf).toContain('(Order: DEMO-0001)');
});

test('upload a PNG photo of a label and see both previews', async ({ app, screen }) => {
  await app.open('/');
  await screen.getByLabel('Shipping label file').setInputFiles('fixtures/demo-label-DEMO-0002.png');
  await screen.getByRole('button', 'Upload label').click();

  await expect(screen.getByRole('heading', 'Your 4x6 label is ready')).toBeVisible();
  await expect(screen.getByRole('img', 'Original upload')).toBeVisible();
  await expect(screen.getByRole('img', '4x6 crop preview')).toBeVisible();
  await expect(screen.getByText('DEMO-0002', { exact: true })).toBeVisible(); // order id read from the file name
});

test('a text file is rejected with a clear error', async ({ app, screen, browser }) => {
  await app.open('/');
  await screen.getByLabel('Shipping label file').setInputFiles('fixtures/not-a-label.txt');
  await screen.getByRole('button', 'Upload label').click();

  await expect(screen.getByRole('alert')).toHaveText('Unsupported file type. Please upload a PDF, PNG or JPG label.');
  await expect(browser).toHaveURL('/'); // we did not move to the crop page
  await expect(screen.getByRole('button', 'Upload label')).toBeEnabled(); // the user can try again
});

test('a renamed file is still rejected (the server checks the bytes, not the name)', async ({ app, screen }) => {
  await app.open('/');
  await screen.getByLabel('Shipping label file').setInputFiles({
    name: 'looks-like-a-label.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('this is not really a PDF - demo data'),
  });
  await screen.getByRole('button', 'Upload label').click();

  await expect(screen.getByRole('alert')).toHaveText('Unsupported file type. Please upload a PDF, PNG or JPG label.');
});

test('clicking upload with no file asks for a file', async ({ app, screen }) => {
  await app.open('/');
  await screen.getByRole('button', 'Upload label').click();
  await expect(screen.getByRole('alert')).toHaveText('Choose a file first.');
});

test('an unknown label id shows "not found"', async ({ app, screen }) => {
  await app.open('/crop?id=lbl-999999');
  await expect(screen.getByRole('alert')).toHaveText('Label not found. Please upload it again.');
  await expect(screen.getByRole('heading', 'Your 4x6 label is ready')).toBeHidden();
});
