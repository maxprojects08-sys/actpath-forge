// The built page in a browser, with the saved answers in place of the service.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { OWN, TICKETS } from '../tickets.js';

const { answers } = JSON.parse(readFileSync(new URL('../saved-answers.json', import.meta.url), 'utf8'));
const NAMES = { 'POSSIBLY PROHIBITED': 'Possibly prohibited', 'HIGH-RISK': 'High-risk', TRANSPARENCY: 'Transparency duties', MINIMAL: 'Minimal risk' };
const PHONE = { width: 390, height: 844 };

const answerTo = (request) => answers.find((saved) => isDeepStrictEqual(saved.request, request))?.response;
/** Plays the service: `reply` gets the request and returns an answer, or null for "service unavailable". */
async function service(page, reply = answerTo) {
  const requests = [];
  await page.route('**/api/forge/classify', async (route) => {
    const request = route.request().postDataJSON();
    requests.push(request);
    const answer = await reply(request);
    await (answer ? route.fulfill({ json: answer }) : route.fulfill({ status: 503, json: { detail: 'Service unavailable' } }));
  });
  return requests;
}
const badge = (page) => page.getByTestId('actpath-risk-badge').first();
const status = (page) => page.locator('.status');

test('the first ticket is answered before the service replies, and then live', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await service(page, async (request) => { await held; return answerTo(request); });
  await page.goto('/');
  await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
  await expect(page.locator('.trace')).toBeVisible();
  await expect(status(page)).toHaveText('');
  release();
  await expect(status(page)).toHaveText(/^Answered live in \d+\.\d s$/);
  await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
});

test('the first answer is in the page without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Is the AI in this ticket legal in the EU?');
  await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
  await expect(page.locator('.ticket mark b')).toHaveCount(1);
  await expect(page.locator('.no-script')).toBeVisible();
  await context.close();
});

for (const ticket of TICKETS) {
  test(`${ticket.id}: the verdict, the words behind it, and one changed fact`, async ({ page }) => {
    await service(page);
    await page.goto(`/#${ticket.id}`);
    const link = page.getByRole('navigation').getByRole('link', { name: ticket.summary });
    await expect(link).toHaveAttribute('aria-current', 'true');
    if (ticket.expect.question) {
      await expect(page.getByText('One question before the verdict')).toBeVisible();
      await page.getByRole('button', { name: 'We use an AI built by someone else' }).click();
    }
    const { label, provision } = ticket.expect.then ?? ticket.expect;
    await expect(badge(page)).toHaveText(NAMES[label]);
    await expect(link).toContainText(NAMES[label]);
    if (provision) {
      await expect(page.getByTestId('actpath-trigger').filter({ hasText: provision })).toBeVisible();
      await expect(page.locator('.ticket mark b').first()).toBeVisible();
      await expect(page.locator('.trace .verdict')).toBeAttached();
    } else await expect(page.locator('.ticket mark')).toHaveCount(0);

    await page.getByRole('button', { name: ticket.change.ask }).click();
    await expect(page.locator('.ticket .text')).toContainText(ticket.change.description);
    await expect(badge(page)).toHaveText(NAMES[ticket.change.expect.label]);
    await expect(page.locator('.moved .risk')).toHaveText([NAMES[label], NAMES[ticket.change.expect.label]]);
    await page.getByRole('button', { name: 'Back to the original ticket' }).click();
    await expect(page.locator('.ticket .text')).toContainText(ticket.description);
  });
}

test('a typed ticket is sent as it is, to this address only, and its answer is never a saved one', async ({ page, baseURL }) => {
  const others = [];
  page.on('request', (request) => { if (!request.url().startsWith(baseURL)) others.push(request.url()); });
  const text = 'Rank people who apply for a job with us.';
  const asked = await service(page, (request) => (request.description.endsWith(text) ? answers.find(({ response }) => response.status === 'needs_input').response : null));
  await page.goto('/#own');
  await expect(page.getByLabel('Description')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Check this ticket' })).toBeDisabled();
  await page.getByLabel('Description').fill(text);
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit the text' })).toBeFocused();
  expect(asked).toEqual([{ description: `${OWN.summary}\n\n${text}` }]);
  expect(others).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie, location.hash])).toEqual([0, 0, '', '#own']);
});

test('when the service is down, the examples keep working and say so, and a typed ticket gets an error', async ({ page }) => {
  await service(page, () => null);
  await page.goto('/#assign');
  await expect(status(page)).toHaveText(/^Answer from \d+ \w+ \d{4}, because the service did not reply$/, { timeout: 15_000 });
  await expect(badge(page)).toHaveText('High-risk');
  await page.getByRole('link', { name: 'Write your own ticket' }).click();
  await page.getByLabel('Description').fill('An AI that ranks job applicants.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.panel')).not.toContainText('Forge');
  await expect(badge(page)).toHaveCount(0);
});

test('when the service is back, an example is asked again', async ({ page }) => {
  let down = true;
  await service(page, (request) => (down ? null : answerTo(request)));
  await page.goto('/#assign');
  await expect(status(page)).toHaveText(/did not reply/, { timeout: 15_000 });
  down = false;
  await page.getByRole('link', { name: 'Mood alerts on calls' }).click();
  await expect(status(page)).toHaveText(/^Answered live/);
  await page.getByRole('link', { name: 'Let an agent hand out work' }).click();
  await expect(status(page)).toHaveText(/^Answered live/);
});

test('the frame speaks about the answer on screen, not about a request that ends later', async ({ page }) => {
  const held = [];
  await service(page, async (request) => {
    if (!request.role) await new Promise((resolve) => { held.push(resolve); });
    return request.role ? answerTo(request) : null;
  });
  await page.goto('/#loan');
  await page.getByRole('button', { name: 'We use an AI built by someone else' }).click();
  await expect(badge(page)).toHaveText('High-risk');
  await expect(status(page)).toHaveText(/^Answered live/);
  for (const release of held) release();
  await page.waitForTimeout(300);
  await expect(status(page)).toHaveText(/^Answered live/);
});

test('while an answer is on its way, the last one is faded and cannot be pressed', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await service(page, async (request) => { if (request.description.includes('component')) await held; return answerTo(request); });
  await page.goto('/#assign');
  await expect(status(page)).toHaveText(/^Answered live/);
  await page.getByRole('button', { name: 'What if it looked at the component' }).click();
  await expect(status(page)).toHaveText('Checking…');
  await expect(page.locator('.answer[data-faded]')).toHaveAttribute('inert', '');
  await expect(page.locator('.ticket mark')).toHaveCount(0);
  await expect(page.getByTestId('actpath-loading')).toBeVisible({ timeout: 5000 });
  release();
  await expect(badge(page)).toHaveText('Minimal risk');
  await expect(page.locator('.moved .risk')).toHaveText(['High-risk', 'Minimal risk']);
});

test('an address with a broken or unknown ending opens the first ticket', async ({ page }) => {
  await service(page);
  for (const ending of ['/#%', '/#no-such-ticket', '/?from=devpost#%E0%A4%A']) {
    await page.goto('about:blank');
    await page.goto(ending);
    await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
    await expect(status(page)).toHaveText(/^Answered live/);
  }
});

test('a visitor’s own ticket is still there after looking at an example, and a new one can be started', async ({ page }) => {
  await service(page, () => answers.find(({ response }) => response.status === 'needs_input').response);
  await page.goto('/#own');
  await page.getByLabel('Description').fill('Half of a');
  await page.getByRole('link', { name: 'Mood alerts on calls' }).click();
  await page.goBack();
  await expect(page.getByLabel('Description')).toHaveValue('Half of a');
  await page.getByLabel('Description').fill('An AI that ranks people who apply for a loan.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  await page.getByRole('link', { name: 'Mood alerts on calls' }).click();
  await page.goBack();
  await expect(page.locator('.ticket .text')).toContainText('An AI that ranks people who apply for a loan.');
  await page.getByRole('link', { name: 'Write your own ticket' }).click();
  await expect(page.getByLabel('Description')).toHaveValue('');
  await expect(status(page)).toHaveText('Answer to the last text you checked');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.ticket .text')).toContainText('An AI that ranks people who apply for a loan.');
});

test('a ticket with only a title says it once', async ({ page }) => {
  const asked = await service(page, () => answers.find(({ response }) => response.status === 'needs_input').response);
  await page.goto('/#own');
  await page.getByLabel('Title').fill('AI that picks which employees get fired');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  await expect(page.locator('.ticket .text')).toHaveText('AI that picks which employees get fired');
  expect(asked).toHaveLength(1);
});

test('a text that is not about an AI gets the panel’s own answer', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#own');
  await page.getByLabel('Title').fill('Broken button');
  await page.getByLabel('Description').fill('The save button on the invoice form does nothing in Safari.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.getByText('No AI system described')).toBeVisible();
  await expect(status(page)).toHaveText('');
  expect(asked).toEqual([]);
});

test('an example can be edited, and the edit can be cancelled', async ({ page }) => {
  await service(page);
  await page.goto('/#summary');
  await expect(badge(page)).toHaveText('Minimal risk');
  await page.locator('.ticket .text p').first().click();
  await expect(page.getByLabel('Description')).toHaveValue(TICKETS.find(({ id }) => id === 'summary').description);
  await page.getByLabel('Description').fill('Something else');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ticket .text')).toContainText(TICKETS.find(({ id }) => id === 'summary').description);
  await expect(page.getByRole('button', { name: 'Edit the text' })).toBeFocused();
});

test('an edited example shows how the verdict moved, and its link brings the original back', async ({ page }) => {
  const rated = TICKETS.find(({ id }) => id === 'summary');
  await service(page);
  await page.goto('/#summary');
  await expect(badge(page)).toHaveText('Minimal risk');
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await expect(page.getByRole('button', { name: rated.change.ask })).toHaveCount(0);
  await page.getByLabel('Description').fill(rated.change.description);
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.locator('.moved .risk')).toHaveText(['Minimal risk', 'High-risk']);
  await page.getByRole('navigation').getByRole('link', { name: rated.summary }).click();
  await expect(page.locator('.ticket .text')).toContainText(rated.description);
  await expect(badge(page)).toHaveText('Minimal risk');
  await expect(page.locator('.moved')).toHaveCount(0);
});

test('answering a question keeps the keyboard in the panel and announces the verdict', async ({ page }) => {
  await service(page);
  await page.goto('/#loan');
  await page.getByRole('button', { name: 'We use an AI built by someone else' }).press('Enter');
  await expect(badge(page)).toHaveText('High-risk');
  await expect(page.getByRole('heading', { name: 'EU AI Act check' })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Annex III point 5(b)' })).toBeAttached();
});

for (const [size, viewport] of [['a laptop', { width: 1280, height: 720 }], ['a phone', PHONE]]) {
  test(`no accessibility problems and no sideways scrolling on ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await service(page);
    for (const hash of ['#mood', '#loan', '#chatbot', '#own']) {
      await page.goto(`/${hash}`);
      if (hash !== '#own') await expect(status(page)).toHaveText(/live/);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map(({ id, nodes }) => ({ hash, id, targets: nodes.map(({ target }) => target.join(' ')) }))).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}
