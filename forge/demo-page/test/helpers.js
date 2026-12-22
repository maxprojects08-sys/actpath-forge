// What all tests of the page share: the saved answers play the service, and a few ways to do what a visitor does.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { expect } from '@playwright/test';
import { BACKLOG } from '../backlog.js';
import { TICKETS } from '../tickets.js';

export const { answers } = JSON.parse(readFileSync(new URL('../saved-answers.json', import.meta.url), 'utf8'));
export const NAMES = { 'POSSIBLY PROHIBITED': 'Possibly prohibited', 'HIGH-RISK': 'High-risk', TRANSPARENCY: 'Transparency duties', MINIMAL: 'Minimal risk' };
/** The colour and the shape of the sign of each verdict. */
export const LEVELS = { 'POSSIBLY PROHIBITED': 'prohibited', 'HIGH-RISK': 'high', TRANSPARENCY: 'transparency', MINIMAL: 'minimal' };
export const PHONE = { width: 390, height: 844 };
/** The same phone while its browser shows its own bars. */
export const PHONE_WITH_BARS = { width: 390, height: 664 };
export const [LIVE, RECORDED, SILENT] = [/^Answered live in \d+\.\d s$/, /^Recorded on \d+ \w+ \d{4}\. Checking live…$/, /^Recorded on \d+ \w+ \d{4}\. The service did not reply\.$/];

export const answerTo = (request) => answers.find((saved) => isDeepStrictEqual(saved.request, request))?.response;
/** The answer that a work item of the example backlog has to get (record.mjs checks the real ones), with its first words as the reason. */
export function answerToBacklog({ description: sent }) {
  const { description, expect: { label = 'MINIMAL', provision, question } } = BACKLOG.find(({ summary }) => sent.startsWith(`${summary}\n\n`));
  if (question === 'annex_iii_area') {
    const options = [['4(b)', 'Work-related decisions'], ['none', 'None of these']].map(([value, name]) => ({ value, label: name, facts: { annex_iii_points: value === 'none' ? [] : [value] } }));
    return { status: 'needs_input', question: { id: question, question: 'What is it used for?', options }, candidate_uses: [{ point_code: '4(b)', confidence: 0.9 }] };
  }
  const { response } = answers.find((saved) => saved.response.verdict?.label === label);
  const phrase = description.split(' ').slice(0, 3).join(' ');
  return { ...response, verdict: { ...response.verdict, triggers: provision ? [{ phrase, quote: phrase, provision }] : [] } };
}
/** Plays the service: `reply` gets the request and returns an answer, or null for "service unavailable". Returns the requests. */
export async function service(page, reply = answerTo) {
  const requests = [];
  await page.context().route('**/api/health', (route) => route.fulfill({ json: { ok: true } }));
  await page.context().route('**/api/forge/classify', async (route) => {
    const request = route.request().postDataJSON();
    requests.push(request);
    const answer = await reply(request);
    await (answer ? route.fulfill({ json: answer }) : route.fulfill({ status: 503, json: { detail: 'Service unavailable' } }));
  });
  return requests;
}
/** Keeps the answers of the service back until `release` is called. */
export function hold(needed = () => true) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  return { release, reply: async (request) => { if (needed(request)) await held; return answerTo(request); } };
}
/** The recorded answer with this verdict, for any text. "Minimal risk" is one for a use that the service knows. */
export const verdictOf = (label) => answers.find(({ response: { verdict, system } }) => verdict?.label === label && (label !== 'MINIMAL' || understands(system, 'Document summarisation'))).response;
const understands = ({ understood }, use) => understood.some(({ fact }) => fact === use);
export const example = (id) => TICKETS.find((ticket) => ticket.id === id);

/** The box of the first screen and its button, the verdict on the screen of the answer, and how it came about. */
export const box = (page) => page.locator('#own-words');
export const check = async (page, text) => { await box(page).fill(text); await page.getByRole('button', { name: 'Check this ticket' }).click(); };
/** Waits until nothing moves, for whoever measures a place. */
export const still = (page) => expect.poll(() => page.evaluate(() => document.getAnimations().filter(({ playState }) => playState === 'running').length)).toBe(0);
export const word = (page) => page.locator('.word');
export const status = (page) => page.locator('.status');
/** The page says which screen it shows (home, question, result, xray, quiz) and in which colour. */
export const screen = (page) => page.locator('.page');
/** The verdict in the app's own panel. */
export const badge = (page) => page.getByTestId('actpath-risk-badge').first();
/** Opens one of the parts of the answer that are closed at first. */
export const openPart = (page, name) => page.locator('.more').getByRole('button', { name, exact: true }).click();
/** What the page says to a screen reader when a screen changes. */
export const said = (page) => page.locator('main > [role="status"]');
export const parts = (page) => page.getByRole('navigation', { name: 'Parts of this page' });
