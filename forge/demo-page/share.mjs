// Draws share.png, the picture that Slack, Jira and others show beside a link to the page, from the page's own signs.
// usage: node demo-page/share.mjs   (from forge/, after npm ci; ACTPATH_CHROMIUM_PATH names a Chromium that is already there)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { here, importBundled } from './bundle.mjs';

const { html } = await importBundled('share.jsx');
const browser = await chromium.launch({ executablePath: process.env.ACTPATH_CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html(`data:font/woff2;base64,${readFileSync(path.join(here, 'fonts/sofia-sans-latin.woff2'), 'base64')}`));
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(here, 'share.png') });
await browser.close();
