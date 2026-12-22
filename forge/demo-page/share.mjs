// Draws share.png, the picture that Slack, Jira and others show beside a link to the page, from the page's own signs,
// and touch-icon.png, the icon for the home screen of a phone, from icon.svg.
// usage: node demo-page/share.mjs   (from forge/, after npm ci; ACTPATH_CHROMIUM_PATH names a Chromium that is already there)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { here, importBundled } from './bundle.mjs';

const { html } = await importBundled('share.jsx');
const browser = await chromium.launch({ executablePath: process.env.ACTPATH_CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html(`data:font/woff2;base64,${readFileSync(path.join(here, 'fonts/inter-latin.woff2'), 'base64')}`));
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(here, 'share.png') });
// A phone cuts the corners itself, so the ground goes to the edge.
await page.setViewportSize({ width: 180, height: 180 });
await page.setContent(`<style>body { margin: 0; background: #1868db; } svg { display: block; width: 180px; height: 180px; }</style>${readFileSync(path.join(here, 'icon.svg'), 'utf8')}`);
await page.screenshot({ path: path.join(here, 'touch-icon.png') });
await browser.close();
