import { generateKeyPairSync } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { signExport } from '../src/signing.js';

test('standalone evidence page verifies locally using the chosen public key', async ({ page }) => {
  const requests = [];
  const fixture = 'http://127.0.0.1:18767/standalone-verifier-fixture';
  await page.route(fixture, (route) => route.fulfill({
    contentType: 'text/html',
    body: readFileSync(new URL('../verify/verify.html', import.meta.url), 'utf8'),
  }));
  page.on('request', (request) => { if (request.url() !== fixture) requests.push(request.url()); });
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const csv = 'Key or page id,Name,Decision log (JSON)\r\nAI-1,Example,\r\n';
  const signed = `${csv}${signExport(csv, privateKey)}\r\n`;
  await page.goto(fixture);
  await page.locator('#file').setInputFiles({ name: 'evidence.csv', mimeType: 'text/csv', buffer: Buffer.from(signed) });
  await page.getByText('Use a different ActPath public key').click();
  await page.locator('#key-file').setInputFiles({ name: 'public.pem', mimeType: 'text/plain',
    buffer: Buffer.from(publicKey.export({ type: 'spki', format: 'pem' })) });
  await expect(page.getByRole('status')).toContainText('VERIFIED: intact and signed by ActPath key');
  expect(requests).toEqual([]);
});
