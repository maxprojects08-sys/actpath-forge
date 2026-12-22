// The built page in a browser, with the saved answers in place of the service.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { BACKLOG } from '../backlog.js';
import { EPICS, IDEAS, OWN, TICKETS } from '../tickets.js';

const { answers } = JSON.parse(readFileSync(new URL('../saved-answers.json', import.meta.url), 'utf8'));
const NAMES = { 'POSSIBLY PROHIBITED': 'Possibly prohibited', 'HIGH-RISK': 'High-risk', TRANSPARENCY: 'Transparency duties', MINIMAL: 'Minimal risk' };
/** The colour and the shape of the sign of each verdict. */
const LEVELS = { 'POSSIBLY PROHIBITED': 'prohibited', 'HIGH-RISK': 'high', TRANSPARENCY: 'transparency', MINIMAL: 'minimal' };
const PHONE = { width: 390, height: 844 };
/** The same phone while its browser shows its own bars. */
const PHONE_WITH_BARS = { width: 390, height: 664 };
const [LIVE, RECORDED, SILENT] = [/^Answered live in \d+\.\d s$/, /^Recorded on \d+ \w+ \d{4}\. Checking live…$/, /^Recorded on \d+ \w+ \d{4}\. The service did not reply\.$/];

const answerTo = (request) => answers.find((saved) => isDeepStrictEqual(saved.request, request))?.response;
/** The answer that a work item of the example backlog has to get (record.mjs checks the real ones), with its first words as the reason. */
function answerToBacklog({ description: sent }) {
  const { description, expect: { label = 'MINIMAL', provision, question } } = BACKLOG.find(({ summary }) => sent.startsWith(`${summary}\n\n`));
  if (question === 'annex_iii_area') {
    const options = [['4(b)', 'Work-related decisions'], ['none', 'None of these']].map(([value, name]) => ({ value, label: name, facts: { annex_iii_points: value === 'none' ? [] : [value] } }));
    return { status: 'needs_input', question: { id: question, question: 'What is it used for?', options }, candidate_uses: [{ point_code: '4(b)', confidence: 0.9 }] };
  }
  const { response } = answers.find((saved) => saved.response.verdict?.label === label);
  const phrase = description.split(' ').slice(0, 3).join(' ');
  return { ...response, verdict: { ...response.verdict, triggers: provision ? [{ phrase, quote: phrase, provision }] : [] } };
}
/** Plays the service: `reply` gets the request and returns an answer, or null for "service unavailable". */
async function service(page, reply = answerTo) {
  const requests = [];
  await page.context().route('**/api/forge/classify', async (route) => {
    const request = route.request().postDataJSON();
    requests.push(request);
    const answer = await reply(request);
    await (answer ? route.fulfill({ json: answer }) : route.fulfill({ status: 503, json: { detail: 'Service unavailable' } }));
  });
  return requests;
}
const example = (id) => TICKETS.find((ticket) => ticket.id === id);
const badge = (page) => page.getByTestId('actpath-risk-badge').first();
/** The verdict beside the sign, the colour of the page, and how the answer came about. */
const word = (page) => page.locator('.word');
const colour = (page) => page.locator('.page');
const status = (page) => page.locator('.status');
/** The signs of the examples, and the links at the top of the page. */
const board = (page) => page.getByRole('navigation', { name: 'Tickets' });
/** What the page says to a screen reader when the answer changes. */
const said = (page) => page.locator('main > [role="status"]');
const parts = (page) => page.getByRole('navigation', { name: 'Parts of this page' });
/** Keeps the answers of the service back until `release` is called. */
function hold(needed = () => true) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  return { release, reply: async (request) => { if (needed(request)) await held; return answerTo(request); } };
}

test('the first ticket is answered before the service replies, and then live', async ({ page }) => {
  const { release, reply } = hold();
  await service(page, reply);
  await page.goto('/');
  await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
  await expect(status(page)).toHaveText(RECORDED);
  release();
  await expect(status(page)).toHaveText(LIVE);
  await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
});

test('every example is answered with the click, and says that the answer was recorded until the live one is there', async ({ page }) => {
  const { release, reply } = hold(({ description }) => !description.startsWith(TICKETS[0].summary));
  const asked = await service(page, reply);
  await page.goto('/');
  await expect(status(page)).toHaveText(LIVE);
  for (const { summary, expect: { label } } of TICKETS.slice(1)) {
    await board(page).getByRole('link', { name: summary }).click();
    await expect(word(page)).toHaveText(NAMES[label] ?? 'One question first');
    await expect(status(page)).toHaveText(RECORDED);
    if (label) await expect(badge(page)).toHaveText(NAMES[label]);
  }
  release();
  await expect(status(page)).toHaveText(LIVE);
  // An example that has been answered live in this visit is not asked again.
  const sent = asked.length;
  await board(page).getByRole('link', { name: TICKETS[0].summary }).click();
  await expect(status(page)).toHaveText(LIVE);
  expect(asked).toHaveLength(sent);
});

test('an address with a ticket of its own never shows the first one', async ({ page }) => {
  await service(page);
  let answer;
  const asked = new Promise((resolve) => { answer = resolve; });
  await page.route('**/demo/app.js', async (route) => { await asked; await route.continue(); });
  await page.goto('/#epic', { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveAttribute('data-level', 'high');
  await expect(page.locator('.ticket')).toBeAttached();
  await expect(page.locator('.ticket')).toBeHidden();
  answer();
  await expect(page.locator('.ticket')).toContainText(example('epic').description);
  await expect(page.locator('.ticket')).toBeVisible();
});

/** How much moves right now, and how much is laid over the page for it. The app's panel has spinners of its own. */
const moving = (page, except = '.panel') => page.evaluate((other) => document.querySelectorAll('.moving > *, .away').length
  + document.getAnimations().filter(({ playState, effect }) => playState === 'running' && !effect.target.closest(other)).length, except);
/** Presses something, and says how many signs leave and arrive in the first picture after it. */
const press = (page, selector) => page.evaluate(async (wanted) => {
  const pressed = document.querySelector(wanted);
  const changed = pressed.matches('a') ? new Promise((resolve) => { window.addEventListener('hashchange', resolve, { once: true }); }) : null;
  pressed.click();
  await changed;
  await new Promise(requestAnimationFrame);
  return ['.leaving', '.arriving'].map((kind) => document.querySelectorAll(`.moving ${kind}`).length);
}, selector);

test('clicks in quick succession end with the right sign, and nothing is left over from what moved', async ({ page }) => {
  await service(page);
  await page.goto('/');
  await expect(status(page)).toHaveText(LIVE);
  for (const ids of [['epic', 'summary', 'epic', 'chatbot', 'mood', 'trick'], ['loan', 'trick', 'loan', 'mood']]) {
    // Each click comes while the signs of the one before are still on their way: never more than one leaves and one arrives.
    for (const id of ids) expect(await press(page, `.board a[href="#${id}"]`), id).toEqual([1, 1]);
    const last = ids.at(-1);
    await expect(board(page).locator('[aria-current]')).toHaveAttribute('href', `#${last}`);
    await expect(colour(page)).toHaveAttribute('data-level', LEVELS[example(last).expect.label]);
    await expect.poll(() => moving(page)).toBe(0);
    await expect(page.locator('.verdict .large')).toBeVisible();
    const small = await board(page).locator('[aria-current] .sign').innerHTML();
    expect(await page.locator('.verdict .large').innerHTML()).toContain(small);
  }
});

test('nothing moves for a visitor who asked for no movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await service(page);
  await page.goto('/');
  for (const selector of ['.board a[href="#epic"]', '.verdict .button', '.board .write', '.ideas button', 'a[href="#xray"]', '.feature button']) {
    await press(page, selector);
    expect(await moving(page, 'nothing'), selector).toBe(0);
  }
});

test('the words that a changed fact brought are underlined, until the original ticket is back', async ({ page }) => {
  await service(page);
  await page.goto('/#chatbot');
  await expect(page.locator('.ticket ins')).toHaveCount(0);
  await page.getByRole('button', { name: example('chatbot').change.ask }).click();
  expect((await page.locator('.ticket ins').allTextContents()).join('')).toBe('and scores the performance of each employee who asks');
  await expect.poll(() => moving(page)).toBe(0);
  await page.getByRole('button', { name: 'Back to the original ticket' }).click();
  await expect(page.locator('.ticket ins')).toHaveCount(0);
  await expect.poll(() => moving(page)).toBe(0);
});

test('the live answer that confirms a recorded one moves nothing', async ({ page }) => {
  const { release, reply } = hold(({ description }) => description.startsWith(example('epic').summary));
  await service(page, reply);
  await page.goto('/');
  await board(page).locator('a[href="#epic"]').click();
  await expect(status(page)).toHaveText(RECORDED);
  await expect.poll(() => moving(page)).toBe(0);
  await page.evaluate(() => { new MutationObserver(() => { document.title = 'Something moved'; }).observe(document.querySelector('.moving'), { childList: true }); });
  release();
  await expect(status(page)).toHaveText(LIVE);
  expect(await moving(page)).toBe(0);
  await expect(page).not.toHaveTitle('Something moved');
});

test('the first answer is in the page without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Is the AI in this ticket legal in the EU?');
  await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
  await expect(page.locator('.ticket mark b')).toHaveCount(1);
  await expect(status(page)).toHaveText(/^Recorded on \d+ \w+ \d{4}\.$/);
  await expect(page.locator('.no-script')).toBeVisible();
  await context.close();
});

test('the browser tab shows the sign of the ticket, and ActPath’s own icon on the X-ray and the quiz', async ({ page }) => {
  await service(page);
  const icon = async () => decodeURIComponent(await page.locator('link[rel="icon"]').getAttribute('href'));
  const [ring, triangle, disc, dashes, own] = [/#c4161c/, /#ffcb1f/, /#0057b8/, /stroke-dasharray/, /\/forge\/static\/icons\/actpath\.svg$/];
  for (const [address, sign] of [['/', ring], ['/#epic', triangle], ['/#chatbot', disc], ['/#xray', own], ['/#loan', dashes], ['/#quiz', own], ['/#mood', ring]]) {
    await page.goto(address);
    await expect.poll(icon).toMatch(sign);
  }
  await page.getByRole('button', { name: example('mood').change.ask }).click();
  await expect.poll(icon).toMatch(triangle);
});

for (const ticket of TICKETS) {
  test(`${ticket.id}: the verdict, its sign, the words behind it, and one changed fact`, async ({ page }) => {
    await service(page);
    await page.goto(`/#${ticket.id}`);
    const link = board(page).getByRole('link', { name: ticket.summary });
    await expect(link).toHaveAttribute('aria-current', 'true');
    if (ticket.expect.question) {
      await expect(page.getByText('One question before the verdict')).toBeVisible();
      await expect(colour(page)).toHaveAttribute('data-level', 'open');
      await page.getByRole('button', { name: 'We use an AI built by someone else' }).click();
    }
    const { label, provision } = ticket.expect.then ?? ticket.expect;
    await expect(badge(page)).toHaveText(NAMES[label]);
    await expect(word(page)).toHaveText(NAMES[label]);
    await expect(colour(page)).toHaveAttribute('data-level', LEVELS[label]);
    await expect(link).toHaveAccessibleName(`${ticket.name} ${NAMES[label]}: ${ticket.summary}`);
    await expect(page).toHaveTitle(`${NAMES[label]}: ${ticket.summary} | ActPath`);
    if (provision) {
      await expect(page.getByTestId('actpath-because').filter({ hasText: provision })).toBeVisible();
      const decided = page.locator('.ticket mark b').first();
      await expect(decided).toBeVisible();
      await expect(page.locator('.because')).toContainText(`“${await decided.textContent()}”`);
    } else await expect(page.locator('.ticket mark')).toHaveCount(0);

    await page.getByRole('button', { name: ticket.change.ask }).click();
    await expect(page.locator('.ticket')).toContainText((ticket.change.linked ?? ticket.change).description);
    await expect(badge(page)).toHaveText(NAMES[ticket.change.expect.label]);
    await expect(word(page)).toHaveText(NAMES[ticket.change.expect.label]);
    await expect(colour(page)).toHaveAttribute('data-level', LEVELS[ticket.change.expect.label]);
    await expect(page.locator('.moved')).toHaveText(`Before: ${NAMES[label]}`);
    await expect(page).toHaveTitle(`${NAMES[ticket.change.expect.label]}: ${ticket.change.summary ?? ticket.summary} | ActPath`);
    await page.getByRole('button', { name: 'Back to the original ticket' }).click();
    await expect(page.locator('.ticket')).toContainText((ticket.linked ?? ticket).description);
    await expect(page.locator('.moved')).toHaveCount(0);
  });
}

test('linked work is read like a Teamwork Graph answer, and the panel shows what it changed', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#epic');
  const { linked } = example('epic');
  await expect(page.locator('.linked mark b')).toHaveText('ranks job applicants');
  await expect(page.locator('.ticket .text mark')).toHaveCount(0);
  const impact = page.getByTestId('actpath-graph-impact');
  // The app keeps a key on one line with an invisible character after its hyphen.
  await expect(impact).toContainText(`Its epic ${linked.key.replace('-', '-\u2060')} does.`);
  await expect(impact).toContainText('Without the Teamwork Graph, this check would have said Minimal risk.');
  await expect(impact.locator('a[href^="/"]')).toHaveCount(0);
  expect(asked.map(({ description }) => description.includes(linked.description))).toEqual([true, false]);
  await page.getByRole('tab', { name: 'Linked work' }).click();
  await expect(page.getByTestId('actpath-graph-in-check')).toBeVisible();
  await expect(page.getByTestId('actpath-graph-publish')).toHaveCount(0);
});

test('the epic that decided can be opened, and it gets the verdict by itself', async ({ page }) => {
  await service(page);
  await page.goto('/#epic');
  const [epic] = EPICS;
  await expect(page.getByTestId('actpath-graph-impact').locator('a[href^="#"]').first()).toHaveAttribute('href', `#${epic.key}`);
  await page.locator('.linked').getByRole('link', { name: epic.summary }).click();
  await expect(page.locator('.ticket .text')).toContainText(epic.description);
  await expect(page.locator('.linked')).toHaveCount(0);
  await expect(badge(page)).toHaveText(NAMES[epic.expect.label]);
  await expect(page.locator('.ticket .text mark b').first()).toBeVisible();
  await expect(board(page).locator('[aria-current]')).toContainText(example('epic').summary);
  await page.goBack();
  await expect(page.locator('.linked')).toContainText(epic.description);
});

test('an edited ticket keeps its epic', async ({ page }) => {
  const asked = await service(page, (request) => answerTo(request) ?? answers.find(({ response }) => response.verdict?.label === 'HIGH-RISK').response);
  await page.goto('/#epic');
  await expect(status(page)).toHaveText(LIVE);
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await page.getByLabel('Description').fill('We test the scoring model before the release.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.locator('.ticket .text')).toContainText('We test the scoring model before the release.');
  await expect.poll(() => asked.some(({ description }) => description.includes('We test the scoring model') && description.includes(example('epic').linked.description))).toBe(true);
});

test('a version that can ship is found, and nothing offers to post it to a work item', async ({ page }) => {
  await service(page, (request) => answerTo(request) ?? answers.find(({ response }) => response.verdict?.label === 'MINIMAL').response);
  await page.goto('/');
  await page.getByRole('button', { name: 'Find a version you can ship' }).click();
  await expect(page.getByText(/^Tried \d+ design changes\. \d+ lead to a version you can ship\.$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose this version' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Add this version/ })).toHaveCount(0);
  await expect(page.getByText('in your name')).toHaveCount(0);
});

test('choosing a version brings the map with both routes into view', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await service(page, (request) => answerTo(request) ?? answers.find(({ response }) => response.verdict?.label === 'MINIMAL').response);
  await page.goto('/');
  await page.getByRole('button', { name: 'Find a version you can ship' }).click();
  const choose = page.getByRole('button', { name: 'Choose this version' }).first();
  await choose.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 400));
  await expect(page.getByTestId('actpath-route')).not.toBeInViewport();
  await choose.click();
  await expect(page.getByTestId('actpath-route').getByText(/^This version: /)).toBeInViewport();
});

test('a changed fact also shows how a question became a verdict', async ({ page }) => {
  await service(page);
  await page.goto('/#loan');
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  await page.getByRole('button', { name: example('loan').change.ask }).click();
  await expect(page.locator('.moved')).toHaveText('Before: One question first');
  await expect(word(page)).toHaveText(NAMES[example('loan').change.expect.label]);
});

test('a text that no longer describes an AI is not shown as a question', async ({ page }) => {
  await service(page);
  await page.goto('/#summary');
  await expect(badge(page)).toHaveText('Minimal risk');
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await page.getByLabel('Title').fill('Broken button');
  await page.getByLabel('Description').fill('The save button on the invoice form does nothing in Safari.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.locator('.panel').getByText('No AI system described')).toBeVisible();
  await expect(page.locator('.moved')).toHaveText('Before: Minimal risk');
  await expect(word(page)).toHaveText('No AI system described');
});

test('a typed ticket is sent as it is, to this address only, and its answer is never a saved one', async ({ page, baseURL }) => {
  const others = [];
  page.on('request', (request) => { if (!request.url().startsWith(baseURL)) others.push(request.url()); });
  const text = 'Rank people who apply for a job with us.';
  const asked = await service(page, (request) => (request.description.endsWith(text) ? answers.find(({ response }) => response.status === 'needs_input').response : null));
  await page.goto('/#own');
  await expect(page.getByLabel('Description')).toBeFocused();
  await page.getByLabel('Description').fill(text);
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit the text' })).toBeFocused();
  await expect(status(page)).toHaveText(LIVE);
  expect(asked[0]).toEqual({ description: `${OWN.summary}\n\n${text}`, all_duties: true });
  expect(asked.every(({ description }) => description === asked[0].description)).toBe(true);
  expect(others).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie, location.hash])).toEqual([0, 0, '', '#own']);
});

test('while a visitor reads a question, its answers are asked for, so the next verdict is there with the click', async ({ page }) => {
  const known = answers.filter(({ request }) => request.description.startsWith(example('loan').summary));
  const answerWith = (role) => known.find(({ request }) => request.role === role && !request.answers).response;
  const asked = await service(page, ({ role }) => answerWith(role));
  await page.goto('/#own');
  await page.getByLabel('Description').fill('The model scores everyone who wants a phone contract.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  const { options } = answerWith(undefined).question;
  await expect.poll(() => asked.length).toBe(1 + options.length);
  await page.context().route('**/api/forge/classify', (route) => route.abort());
  await page.getByRole('button', { name: 'We use an AI built by someone else' }).click();
  await expect(badge(page)).toHaveText('High-risk');
  await expect(status(page)).toHaveText(LIVE);
  expect(asked).toHaveLength(1 + options.length);
});

test('a ready-made ticket is checked with one click, and the list is back for a new one', async ({ page }) => {
  await service(page);
  await page.goto('/#own');
  await expect(page.getByRole('heading', { name: 'Or check one of these' })).toBeVisible();
  for (const { description, expect: { label } } of IDEAS) {
    await page.getByRole('button', { name: description }).click();
    await expect(page.locator('.ticket .text')).toContainText(description);
    await expect(word(page)).toHaveText(NAMES[label] ?? 'One question first');
    await expect(status(page)).toHaveText(LIVE);
    await board(page).getByRole('link', { name: 'Write your own ticket' }).click();
    await expect(page.getByLabel('Description')).toHaveValue('');
  }
});

test('when the service is down, the examples keep working and say so, and a typed ticket gets an error', async ({ page }) => {
  await service(page, () => null);
  await page.goto('/#assign');
  await expect(status(page)).toHaveText(SILENT, { timeout: 15_000 });
  await expect(badge(page)).toHaveText('High-risk');
  await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
  await page.getByRole('link', { name: 'Write your own ticket' }).click();
  await page.getByLabel('Description').fill('An AI that ranks job applicants.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 15_000 });
  await expect(word(page)).toHaveText('No answer');
  await expect(page.locator('.panel')).not.toContainText('Forge');
  await expect(badge(page)).toHaveCount(0);
});

test('when the visitor is offline, the panel and the X-ray say it once, in words of this page', async ({ page }) => {
  const [title, why] = ['ActPath could not check this', 'This page could not reach the ActPath service. Try again in a moment.'];
  await page.goto('/#own');
  await page.route('**/api/**', (route) => route.abort());
  await page.getByLabel('Description').fill('An AI that ranks job applicants.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.locator('.panel-body')).toHaveText(`${title}${why}Try again`);
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await page.getByRole('button', { name: 'X-ray my backlog' }).click();
  await expect(page.getByTestId('xray').getByText(why)).toBeVisible();
  await expect(page.getByTestId('xray')).not.toContainText('Forge');
});

test('when the service is back, an example is asked again', async ({ page }) => {
  let down = true;
  const { summary } = example('assign');
  const asked = await service(page, (request) => (down ? null : answerTo(request)));
  await page.goto('/#assign');
  await expect(status(page)).toHaveText(SILENT, { timeout: 15_000 });
  down = false;
  await page.getByRole('link', { name: TICKETS[0].summary }).click();
  await expect(status(page)).toHaveText(LIVE);
  await page.getByRole('link', { name: summary }).click();
  await expect.poll(() => asked.filter(({ description }) => description.startsWith(summary)).length).toBe(2);
  await expect(status(page)).toHaveText(LIVE);
  await expect(page.getByRole('button', { name: 'Check again' })).toHaveCount(0);
});

test('the page speaks about the answer on screen, not about a request that ends later', async ({ page }) => {
  const held = [];
  await service(page, async (request) => {
    if (!request.role) await new Promise((resolve) => { held.push(resolve); });
    return request.role ? answerTo(request) : null;
  });
  await page.goto('/#loan');
  await page.getByRole('button', { name: 'We use an AI built by someone else' }).click();
  await expect(badge(page)).toHaveText('High-risk');
  await expect(status(page)).toHaveText(LIVE);
  for (const release of held) release();
  await page.waitForTimeout(300);
  await expect(status(page)).toHaveText(LIVE);
});

test('while the answer to a typed text is on its way, the last one is faded and cannot be pressed', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const minimal = answers.find(({ response }) => response.verdict?.label === 'MINIMAL').response;
  await service(page, async (request) => { if (answerTo(request)) return answerTo(request); await held; return minimal; });
  await page.goto('/#assign');
  await expect(status(page)).toHaveText(LIVE);
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await page.getByLabel('Description').fill('We are building an AI that sorts our screws by size.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(word(page)).toHaveText('Checking…');
  await expect(colour(page)).toHaveAttribute('data-level', 'open');
  await expect(status(page)).toHaveCount(0);
  await expect(page.locator('.answer[data-faded]')).toHaveAttribute('inert', '');
  await expect(page.locator('.ticket mark')).toHaveCount(0);
  await expect(page.getByTestId('actpath-loading')).toBeVisible({ timeout: 5000 });
  release();
  await expect(badge(page)).toHaveText('Minimal risk');
  await expect(word(page)).toHaveText('Minimal risk');
  await expect(page.locator('.moved')).toHaveText('Before: High-risk');
});

test('an address with a broken or unknown ending opens the first ticket', async ({ page }) => {
  await service(page);
  for (const ending of ['/#%', '/#no-such-ticket', '/?from=devpost#%E0%A4%A']) {
    await page.goto('about:blank');
    await page.goto(ending);
    await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
    await expect(status(page)).toHaveText(LIVE);
  }
});

test('a visitor’s own ticket is still there after looking at an example, and a new one can be started', async ({ page }) => {
  await service(page, () => answers.find(({ response }) => response.status === 'needs_input').response);
  await page.goto('/#own');
  await page.getByLabel('Description').fill('Half of a');
  await page.getByRole('link', { name: TICKETS[0].summary }).click();
  await page.goBack();
  await expect(page.getByLabel('Description')).toHaveValue('Half of a');
  await page.getByLabel('Description').fill('An AI that ranks people who apply for a loan.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  await page.getByRole('link', { name: TICKETS[0].summary }).click();
  await page.goBack();
  await expect(page.locator('.ticket .text')).toContainText('An AI that ranks people who apply for a loan.');
  await page.getByRole('link', { name: 'Write your own ticket' }).click();
  await expect(page.getByLabel('Description')).toHaveValue('');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.ticket .text')).toContainText('An AI that ranks people who apply for a loan.');
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await expect(page.locator('.panel')).toContainText('Answer to the last text you checked');
});

test('an empty ticket is not sent, and the form says what is missing', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#own');
  const description = page.getByLabel('Description');
  await expect(description).toHaveAccessibleDescription('');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(description).toBeFocused();
  await expect(description).toHaveAttribute('aria-invalid', 'true');
  await expect(description).toHaveAccessibleDescription('Describe what the AI should do. One sentence is enough.');
  await description.fill('A');
  await expect(description).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('.problem')).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('a ticket with only a title says it once', async ({ page }) => {
  const asked = await service(page, () => answers.find(({ response }) => response.status === 'needs_input').response);
  await page.goto('/#own');
  await page.getByLabel('Title').fill('AI that picks which employees get fired');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.getByText('One question before the verdict')).toBeVisible();
  await expect(page.locator('.ticket .text')).toHaveText('AI that picks which employees get fired');
  expect(asked[0].description).toBe('AI that picks which employees get fired\n\nAI that picks which employees get fired');
});

/** Starts the X-ray and waits for its last answer. */
async function runXray(page) {
  await page.getByRole('button', { name: 'X-ray my backlog' }).click();
  await expect(page.getByRole('button', { name: 'X-ray again' })).toBeVisible();
}

test('the X-ray finds what the law is about in the example backlog, and a finding opens its work item', async ({ page }) => {
  const asked = await service(page, answerToBacklog);
  await page.goto('/#xray');
  await runXray(page);
  const xray = page.getByTestId('xray');
  const count = (test) => BACKLOG.filter((item) => item.expect && test(item.expect)).length;
  const found = count(({ outcome }) => ['finding', 'question'].includes(outcome));
  await expect(xray.getByRole('heading', { name: `${found} AI systems nobody has checked. ${count(({ label }) => label === 'PROHIBITED')} should not ship as described.` })).toBeVisible();
  await expect(xray.getByText(/^Searched/)).toContainText(new RegExp(`^Searched ${BACKLOG.length} work items in \\d+ seconds? and ran the AI Act on the ${count(() => true)} that could involve AI\\.$`));
  await expect(xray.getByText(/never say “AI”/)).toContainText(String(count(({ saysAi }) => saysAi === false)));
  await xray.getByRole('button', { name: `Show all ${found}` }).click();
  await expect(xray.getByTestId('xray-finding')).toHaveCount(found);
  // The backlog beside it shows a sign for each of them, and says it too.
  await expect(page.locator('.wall [data-state="found"] .sign')).toHaveCount(found);
  const banned = BACKLOG.find((item) => item.expect?.label === 'PROHIBITED');
  await expect(page.locator('.wall').getByRole('link', { name: `${banned.key} ` })).toHaveAccessibleName(`${banned.key} Possibly prohibited: ${banned.summary}`);
  await expect(said(page)).toHaveText(`${found} AI systems nobody has checked. ${count(({ label }) => label === 'PROHIBITED')} should not ship as described.`);
  // Only work items that could involve AI are sent to the service, and there is no register here to add them to.
  expect(asked.every(({ description }) => BACKLOG.some(({ summary, expect: known }) => known && description.startsWith(summary)))).toBe(true);
  await expect(page.getByRole('button', { name: /register/ })).toHaveCount(0);

  const { key, summary, description } = BACKLOG.find((item) => item.expect?.label === 'PROHIBITED');
  const opened = page.waitForEvent('popup');
  await xray.getByRole('link', { name: `${key} ${summary}` }).click();
  const ticket = await opened;
  await expect(ticket.locator('.ticket')).toContainText(description);
  await expect(badge(ticket)).toHaveText(NAMES['POSSIBLY PROHIBITED']);
  await expect(colour(ticket)).toHaveAttribute('data-level', 'prohibited');
  await expect(parts(ticket).locator('[aria-current]')).toHaveText('Backlog X-ray');
  await parts(ticket).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(ticket.getByRole('button', { name: 'X-ray my backlog' })).toBeVisible();
});

test('a ticket opened from the end of the list is shown from its top, and Back returns to the finished X-ray', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 }); // too low for the whole list
  const asked = await service(page, answerToBacklog);
  await page.goto('/#xray');
  await runXray(page);
  const sent = asked.length;
  const { key, description } = BACKLOG.at(-1);
  const last = page.getByRole('link', { name: new RegExp(`^${key} `) });
  await last.scrollIntoViewIfNeeded();
  const left = await page.evaluate(() => window.scrollY);
  expect(left).toBeGreaterThan(0);
  await last.click();
  await expect(page.locator('.ticket')).toContainText(description);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect(page.getByRole('button', { name: 'X-ray again' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left);
  expect(asked).toHaveLength(sent);
});

test('the line of the X-ray reads no further than the service is asked, and is gone at the end with everything it left', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await service(page, async (request) => { await held; return answerTo(request) ?? answerToBacklog(request); });
  await page.goto('/#xray');
  const states = () => page.locator('.wall > li').evaluateAll((items) => items.map((item) => item.dataset.state));
  const line = () => page.evaluate(() => document.getAnimations().filter(({ effect }) => effect.pseudoElement === '::after').length);
  expect(new Set(await states())).toEqual(new Set(['unread']));
  await page.getByRole('button', { name: 'X-ray my backlog' }).click();
  await expect.poll(states).toContain('checking');
  const asked = (await states()).lastIndexOf('checking');
  expect(new Set((await states()).slice(0, asked + 1))).toEqual(new Set(['checking', 'passed']));
  expect(new Set((await states()).slice(asked + 1))).toEqual(new Set(['unread']));
  // It waits there until the X-ray asks about more.
  expect(await line()).toBe(1);
  release();
  await expect(page.getByRole('button', { name: 'X-ray again' })).toBeVisible();
  expect(await states()).not.toContain('unread');
  await expect.poll(() => moving(page, '.feature')).toBe(0);
  expect(await line()).toBe(0);
  await expect(page.locator('.wall .ring')).toHaveCount(0);

  // The signs that were there before are not put on again.
  await parts(page).getByRole('link', { name: 'Tickets' }).click();
  await expect(status(page)).toHaveText(LIVE);
  await page.goBack();
  await expect(page.locator('.wall [data-state="found"] .sign').first()).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('.wall').getAnimations({ subtree: true }).length)).toBe(0);
});

test('an X-ray goes on while the visitor looks at a ticket', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await service(page, async (request) => { if (answerTo(request)) return answerTo(request); await held; return answerToBacklog(request); });
  await page.goto('/#xray');
  await page.getByRole('button', { name: 'X-ray my backlog' }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await parts(page).getByRole('link', { name: 'Tickets' }).click();
  await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
  release();
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(page.getByRole('button', { name: 'X-ray again' })).toBeVisible();
});

test('when the service is down, the X-ray says so and can be started again', async ({ page }) => {
  let down = true;
  await service(page, (request) => (down ? null : answerToBacklog(request)));
  await page.goto('/#xray');
  await page.getByRole('button', { name: 'X-ray my backlog' }).click();
  await expect(page.getByTestId('xray').getByText('ActPath service', { exact: false }).first()).toBeVisible();
  down = false;
  await page.getByTestId('xray').getByRole('button', { name: /again/i }).click();
  await expect(page.getByRole('heading', { name: /AI systems nobody has checked/ })).toBeVisible();
});

test('the quiz opens on its first case and plays a whole round without asking the service', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#quiz');
  const quiz = page.getByRole('region', { name: 'Quiz' });
  for (let at = 1; at <= 5; at += 1) {
    await expect(quiz.getByText(`Case ${at} of 5`)).toBeVisible();
    await quiz.getByRole('button', { name: /^Banned/ }).click();
    await expect(quiz.getByRole('link', { name: /on EUR-Lex$/ })).toBeVisible();
    await quiz.getByRole('button', { name: at < 5 ? 'Next case' : 'See the score' }).click();
  }
  await expect(quiz.getByRole('heading', { name: 'The law wins 3 to 2' })).toBeVisible();
  await expect(quiz.getByText(/totals of your site/)).toHaveCount(0);
  expect(asked).toEqual([]);
  await parts(page).getByRole('link', { name: 'Tickets' }).click();
  await expect(badge(page)).toHaveText(NAMES[TICKETS[0].expect.label]);
});

test('a text that is not about an AI gets the panel’s own answer', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#own');
  await page.getByLabel('Title').fill('Broken button');
  await page.getByLabel('Description').fill('The save button on the invoice form does nothing in Safari.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.locator('.panel').getByText('No AI system described')).toBeVisible();
  await expect(word(page)).toHaveText('No AI system described');
  await expect(status(page)).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('an example can be edited, and the edit can be cancelled', async ({ page }) => {
  await service(page);
  await page.goto('/#summary');
  await expect(badge(page)).toHaveText('Minimal risk');
  await page.locator('.ticket .text p').first().click();
  await expect(page.getByLabel('Description')).toHaveValue(example('summary').description);
  await page.getByLabel('Description').fill('Something else');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ticket .text')).toContainText(example('summary').description);
  await expect(page.getByRole('button', { name: 'Edit the text' })).toBeFocused();
});

test('an edited example shows how the verdict moved, and its link brings the original back', async ({ page }) => {
  const rated = example('summary');
  await service(page);
  await page.goto('/#summary');
  await expect(badge(page)).toHaveText('Minimal risk');
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await expect(page.getByRole('button', { name: rated.change.ask })).toHaveCount(0);
  await page.getByLabel('Description').fill(rated.change.description);
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.locator('.moved')).toHaveText('Before: Minimal risk');
  await expect(word(page)).toHaveText('High-risk');
  await board(page).getByRole('link', { name: rated.summary }).click();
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
  await expect(said(page)).toHaveText('High-risk: Loan decisions in ten seconds. The words that decide: “consumer loan”, Annex III point 5(b).');
});

test('the first Tab offers a way past the tickets, to the panel or to what is in its place', async ({ page }) => {
  await service(page);
  for (const [hash, name, heading] of [['', 'panel', 'EU AI Act check'], ['#xray', 'X-ray', 'X-ray my backlog'], ['#quiz', 'quiz', 'Beat the law']]) {
    await page.goto('about:blank');
    await page.goto(`/${hash}`);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: `Skip to the ${name}` })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: heading })).toBeFocused();
  }
});

test('when a button goes away after a press, the keyboard and the window stay with what comes next', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await service(page, (request) => answerTo(request) ?? answerToBacklog(request));
  await page.goto('/#xray');
  await page.getByRole('button', { name: 'X-ray my backlog' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'X-ray my backlog' })).toBeFocused();
  await expect(said(page)).toHaveText(/AI systems nobody has checked/);

  await page.goto('/#quiz');
  const quiz = page.getByRole('region', { name: 'Quiz' });
  for (let at = 1; at <= 5; at += 1) {
    await quiz.getByRole('button', { name: /^Banned/ }).click();
    await quiz.getByRole('button', { name: at < 5 ? 'Next case' : 'See the score' }).click();
    const next = quiz.getByRole('heading', { level: 3 }).first();
    await expect(next).toBeFocused();
    await expect(next).toBeInViewport({ ratio: 1 });
  }

  await page.goto('/#epic');
  await page.locator('.linked').getByRole('link', { name: EPICS[0].summary }).press('Enter');
  await expect(page.locator('.ticket .text')).toContainText(EPICS[0].description);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('on a phone, a ready-made ticket is shown from its top, and the board never hides what has the keyboard', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await service(page);
  await page.goto('/#own');
  await page.getByLabel('Description').focus();
  const ideas = page.locator('.ideas button');
  for (let i = 0; i < 40 && !(await ideas.last().evaluate((node) => node === document.activeElement)); i += 1) {
    await page.keyboard.press('Tab');
    const seen = () => page.evaluate(() => {
      const node = document.activeElement;
      const { left, bottom } = node.getBoundingClientRect();
      const { outlineColor, outlineStyle } = getComputedStyle(node);
      const ground = node.closest('.board') && getComputedStyle(node.closest('.board')).backgroundColor;
      return node.contains(document.elementFromPoint(left + 20, bottom - 12)) && outlineStyle === 'solid' && outlineColor !== ground;
    });
    await expect.poll(seen, await page.evaluate(() => document.activeElement.textContent)).toBe(true);
  }
  await expect(ideas.last()).toBeFocused();
  await ideas.last().click();
  await expect(word(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Edit the text' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Edit the text' })).toBeInViewport({ ratio: 1 });
});

test('in high contrast mode the deciding words can be read, and edges show the buttons and the open ticket', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await service(page);
  await page.goto('/');
  await expect(status(page)).toHaveText(LIVE);
  const style = (locator) => locator.evaluate((node) => {
    const { color, backgroundColor, borderTopWidth, borderTopColor } = getComputedStyle(node);
    return { color, backgroundColor, borderTopWidth, borderTopColor };
  });
  const words = await style(page.locator('.ticket mark b'));
  expect(words.color).not.toBe(words.backgroundColor);
  expect(words.backgroundColor).not.toBe((await style(page.locator('.ticket'))).backgroundColor);
  for (const name of [example('mood').change.ask, 'Edit the text']) expect((await style(page.getByRole('button', { name }))).borderTopWidth).toBe('2px');
  const [open, other] = await Promise.all(['mood', 'epic'].map((id) => style(board(page).getByRole('link', { name: example(id).summary }))));
  expect(open.borderTopColor).not.toBe(other.borderTopColor);
});

test('each new answer is announced once: not the first one, and not again when the live one says the same', async ({ page }) => {
  await service(page);
  await page.addInitScript(() => {
    window.said = [];
    // Everything that appears in a live region, wherever it is on the page.
    new MutationObserver((changes) => {
      for (const { target, addedNodes } of changes) {
        const region = [target, ...addedNodes].map((node) => (node.closest ? node : node.parentElement)).map((node) => node?.closest('[role="status"], [role="alert"]') ?? node?.querySelector?.('[role="status"], [role="alert"]')).find(Boolean);
        if (region?.textContent.trim() && window.said.at(-1) !== region.textContent) window.said.push(region.textContent);
      }
    }).observe(document, { childList: true, characterData: true, subtree: true });
  });
  const all = () => page.evaluate(() => window.said);
  await page.goto('/');
  await expect(status(page)).toHaveText(LIVE);
  expect(await all()).toEqual([]);
  const news = [
    `High-risk: ${example('mood').summary}. The words that decide: “customers sound stressed”, Annex III point 1(c). Before: Possibly prohibited.`,
    `Minimal risk: ${example('summary').summary}. Only the general duties apply.`,
  ];
  await page.getByRole('button', { name: example('mood').change.ask }).click();
  await expect(said(page)).toHaveText(news[0]);
  await expect(status(page)).toHaveText(LIVE);
  await board(page).getByRole('link', { name: example('summary').summary }).click();
  await expect(said(page)).toHaveText(news[1]);
  await expect(status(page)).toHaveText(LIVE);
  expect(await all()).toEqual(news);
});

test('the title of the tab says where the visitor is, but never what they typed', async ({ page }) => {
  await service(page, () => answers.find(({ response }) => response.verdict?.label === 'HIGH-RISK').response);
  await page.goto('/#quiz');
  await expect(page).toHaveTitle('Quiz | ActPath');
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(page).toHaveTitle('Backlog X-ray | ActPath');
  await page.goto('/#own');
  await expect(page).toHaveTitle('Write your own ticket | ActPath');
  await page.getByLabel('Title').fill('Our secret plan');
  await page.getByLabel('Description').fill('An AI that ranks job applicants.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page).toHaveTitle('High-risk: your own ticket | ActPath');
  await expect(said(page)).toContainText('High-risk: your own ticket.');
});

test('the ticket and the stand agree on the words that decide, and the changed fact is one of them', async ({ page }) => {
  await service(page);
  const { change } = example('mood');
  await page.goto('/');
  await expect(page.locator('.because')).toHaveText('The words that decide: “agents sound stressed”');
  await page.getByRole('button', { name: change.ask }).click();
  await expect(page.locator('.because')).toHaveText('The words that decide: “customers sound stressed”');
  await expect(page.locator('.ticket mark')).toHaveText('customers sound stressed');
});

test('a low verdict for a text that is not in English is not shown as a verdict', async ({ page }) => {
  const { response } = answers.find((saved) => saved.response.verdict?.label === 'MINIMAL');
  await service(page, () => response);
  await page.goto('/#own');
  await page.getByLabel('Description').fill('Nous voulons un outil qui résume les longs fils de discussion pour notre équipe.');
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(page.locator('.panel')).toContainText('ActPath needs more information');
  await expect(word(page)).toHaveText('No verdict yet');
  await expect(colour(page)).toHaveAttribute('data-level', 'open');
});

test('on a phone, nothing is wider than the screen when everything is open', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await service(page, (request) => answerTo(request) ?? (BACKLOG.some(({ summary }) => request.description.startsWith(summary)) ? answerToBacklog(request)
    : answers.find(({ response }) => response.verdict?.label === 'MINIMAL').response));
  const tooWide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.goto('/#xray');
  await runXray(page);
  await page.getByRole('button', { name: /^Show all/ }).click();
  await page.getByRole('button', { name: /with only general duties$/ }).click();
  expect(await tooWide()).toBeLessThanOrEqual(0);
  for (const { id } of TICKETS.filter(({ expect: { label } }) => ['POSSIBLY PROHIBITED', 'HIGH-RISK'].includes(label))) {
    await page.goto(`/#${id}`);
    await expect(status(page)).toHaveText(LIVE);
    await page.getByRole('button', { name: 'Find a version you can ship' }).click();
    await expect(page.getByText(/^Tried|^The deciding words are not in/)).toBeVisible();
    const more = page.getByRole('button', { name: /^Show (the new wording|\d+ more)/ });
    while (await more.count()) await more.first().click();
    expect(await tooWide(), id).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 320, height: 568 });
  for (const { id } of TICKETS) {
    await page.goto(`/#${id}`);
    await expect(status(page)).toHaveText(LIVE);
    expect(await tooWide(), `${id} on a narrow phone`).toBeLessThanOrEqual(0);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE_WITH_BARS, hasTouch: true, isMobile: true });

  test('the first view holds the ticket, its sign, the verdict, its button and the title of the app’s panel, above signs with names', async ({ page }) => {
    await service(page);
    for (const viewport of [PHONE_WITH_BARS, { width: 360, height: 664 }, { width: 412, height: 915 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await expect(status(page)).toHaveText(LIVE);
      const bar = await board(page).boundingBox();
      expect(bar.y + bar.height).toBe(viewport.height);
      for (const part of [page.getByRole('heading', { level: 1 }), page.locator('.ticket'), page.locator('.verdict .large'), word(page), page.locator('.verdict .button'), page.getByRole('heading', { name: 'EU AI Act check' })]) {
        const { y, height } = await part.boundingBox();
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y + height).toBeLessThanOrEqual(bar.y);
      }
      for (const name of [...TICKETS.map((ticket) => ticket.name), 'Write']) {
        const link = board(page).getByRole('link', { name: new RegExp(`^${name}\\b`) });
        const [target, text] = [await link.boundingBox(), await link.locator('span:not(.hidden)').boundingBox()];
        expect(target.height, name).toBeGreaterThanOrEqual(44);
        expect(target.width, name).toBeGreaterThanOrEqual(39);
        expect(text.width, name).toBeGreaterThan(15);
        expect(text.x + text.width, name).toBeLessThanOrEqual(viewport.width);
      }
    }
    await page.setViewportSize(PHONE_WITH_BARS);
    for (const { id } of TICKETS.filter(({ linked }) => !linked)) {
      await page.goto(`/#${id}`);
      await expect(status(page)).toHaveText(LIVE);
      const [last, bar] = [await status(page).boundingBox(), await board(page).boundingBox()];
      expect(last.y + last.height, id).toBeLessThan(bar.y);
    }
  });

  test('the signs make room for the keyboard while a visitor types, and the form stays in view', async ({ page }) => {
    await service(page);
    await page.goto('/#own');
    // The keyboard would cover the ready-made tickets, so it waits for a tap.
    await expect(page.getByLabel('Description')).not.toBeFocused();
    await expect(board(page)).toBeInViewport();
    await page.getByLabel('Description').tap();
    await expect(board(page)).not.toBeInViewport();
    // The keyboard leaves this much of the window.
    await page.setViewportSize({ width: 390, height: 320 });
    await page.keyboard.type('An AI that ranks job applicants.');
    await expect(page.getByLabel('Description')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Check this ticket' })).toBeInViewport({ ratio: 1 });
    await page.setViewportSize(PHONE_WITH_BARS);
    await page.getByRole('button', { name: 'Check this ticket' }).tap();
    await expect(board(page)).toBeInViewport({ ratio: 1 });
  });

  test('the quiz shows its first question and its first answers in the first view', async ({ page }) => {
    await page.goto('/#quiz');
    await expect(page.getByRole('list').filter({ hasText: 'Social scoring' }).getByRole('listitem')).toHaveCount(8);
    for (const answer of ['Banned', 'High-risk']) await expect(page.locator('.feature').getByRole('button', { name: answer })).toBeInViewport({ ratio: 1 });
  });

  test('the X-ray brings the backlog into view when it starts, and says what its dots and signs are', async ({ page }) => {
    await service(page, answerToBacklog);
    await page.goto('/#xray');
    await expect(page.getByText('Each dot is a work item.')).toBeVisible();
    const start = page.getByRole('button', { name: 'X-ray my backlog' });
    await expect(start).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect(page.locator('.wall')).not.toBeInViewport({ ratio: 0.5 });
    await start.tap();
    await expect(page.locator('.wall')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'X-ray again' })).toBeVisible();
    await expect(page.locator('.wall')).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Each sign opens its ticket.')).toBeVisible();
    const { key, description } = BACKLOG.find((item) => item.expect?.label === 'PROHIBITED');
    await page.locator('.wall').getByRole('link', { name: new RegExp(`^${key} `) }).tap();
    await expect(page.locator('.ticket')).toContainText(description);
  });
});

test('on a phone on its side and on a tablet, the ticket and what the law says stand side by side', async ({ page }) => {
  await service(page);
  const sideBySide = async (left, right) => {
    const [a, b] = [await left.boundingBox(), await right.boundingBox()];
    expect(a.x + a.width).toBeLessThan(b.x);
    expect(b.y).toBeLessThan(a.y + a.height);
  };
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await expect(status(page)).toBeInViewport({ ratio: 1 });
  await sideBySide(page.locator('.ticket'), page.locator('.verdict'));
  await page.setViewportSize({ width: 1024, height: 768 });
  for (const { id } of TICKETS) {
    await page.goto(`/#${id}`);
    await expect(status(page)).toHaveText(LIVE);
    const [last, bar] = [await status(page).boundingBox(), await board(page).boundingBox()];
    expect(last.y + last.height, id).toBeLessThan(bar.y);
  }
  await sideBySide(page.locator('.stand'), page.locator('.panel'));
});

test('the browser’s own bars and the space around the page have the colour of the stand, from the first moment', async ({ page }) => {
  await service(page);
  await page.setViewportSize(PHONE);
  let send;
  const asked = new Promise((resolve) => { send = resolve; });
  await page.route('**/demo/app.js', async (route) => { await asked; await route.continue(); });
  const colours = () => page.evaluate(() => [document.querySelector('meta[name="theme-color"]').content, getComputedStyle(document.documentElement).backgroundColor]);
  await page.goto('/#epic', { waitUntil: 'commit' });
  await expect.poll(colours).toEqual(['#ffcb1f', 'rgb(255, 203, 31)']);
  send();
  await expect(word(page)).toHaveText('High-risk');
  expect(await colours()).toEqual(['#ffcb1f', 'rgb(255, 203, 31)']);
  for (const [name, ...expected] of [['Calls', '#c4161c', 'rgb(196, 22, 28)'], ['Chatbot', '#0057b8', 'rgb(0, 87, 184)'], ['Summary', '#1f8048', 'rgb(31, 128, 72)'], ['Loans', '#d8dade', 'rgb(216, 218, 222)']]) {
    await board(page).getByRole('link', { name: new RegExp(`^${name}`) }).click();
    await expect.poll(colours).toEqual(expected);
  }
  await parts(page).getByRole('link', { name: 'X-ray' }).click();
  await expect.poll(colours).toEqual(['#1b1b1d', 'rgb(27, 27, 29)']);
});

/** What is wrong with the stand on screen: parts that end below the window or outside the stand, and parts that cover each other. */
function faultsOfStand() {
  const edge = document.querySelector('.stand').getBoundingClientRect();
  const textIn = (element) => { const range = document.createRange(); range.selectNodeContents(element); return range.getBoundingClientRect(); };
  const boxes = Object.entries({
    '.stand .top': 0, '.stand h1': 1, '.ticket': 0, '.wall': 0, '.verdict .large': 0, '.word': 1, '.because': 1, '.moved': 1, '.verdict .button': 0, '.status': 1,
    '.board .sign': 0, '.board li a > span:not(.hidden)': 1, '.board .write': 0,
  }).flatMap(([selector, isText]) => [...document.querySelectorAll(selector)].filter((element) => element.getClientRects().length)
    .map((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      const { left, right } = isText ? textIn(element) : element.getBoundingClientRect();
      return { name: `${selector} ${element.textContent.slice(0, 20)}`, left, right, top, bottom };
    }));
  const outside = boxes.filter(({ left, right, top, bottom }) => left < edge.left || right > edge.right || top < 0 || bottom > window.innerHeight).map(({ name }) => `${name} is out of sight`);
  const covered = boxes.flatMap((a, i) => boxes.slice(i + 1)
    .filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2).map((b) => `${a.name} and ${b.name} cover each other`));
  return [...outside, ...covered];
}
for (const [width, height] of [[1280, 585], [1280, 650], [1366, 650], [1536, 730], [1512, 858], [1920, 960]]) {
  test(`in a window of ${width} by ${height}, every ticket, its big sign and the board are in sight together`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // The stand is fullest while it still says that it checks, so every answer waits until that has been looked at.
    let [answered, release] = [];
    const holdNext = () => { answered = new Promise((resolve) => { release = resolve; }); };
    const inSight = async (name) => {
      const places = [];
      for (const words of [RECORDED, LIVE]) {
        await expect(status(page)).toHaveText(words);
        expect(await page.evaluate(faultsOfStand), `${name} (${words})`).toEqual([]);
        places.push(await page.locator('.verdict').locator('.large, .word, .button').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().toJSON())));
        release();
      }
      expect(places[1], `${name}: nothing moves when the live answer comes`).toEqual(places[0]);
      expect(places[0][0].width, `${name}: the sign`).toBeGreaterThan(.29 * height);
      holdNext();
    };
    holdNext();
    await service(page, async (request) => { await answered; return answerTo(request) ?? answerToBacklog(request); });
    await page.goto('/');
    for (const { summary, change } of TICKETS) {
      await board(page).getByRole('link', { name: summary }).click();
      await inSight(summary);
      await page.getByRole('button', { name: change.ask }).click();
      await inSight(change.ask);
    }
    release();
    for (const { description } of IDEAS) {
      await page.getByRole('link', { name: 'Write your own ticket' }).click();
      expect(await page.evaluate(faultsOfStand), 'the empty form').toEqual([]);
      const idea = page.getByRole('button', { name: description });
      await expect(idea).toBeInViewport({ ratio: 1 });
      await idea.click();
      await expect(status(page)).toHaveText(LIVE);
      expect(await page.evaluate(faultsOfStand), description).toEqual([]);
    }
    await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
    expect(await page.evaluate(faultsOfStand), 'the backlog').toEqual([]);
    expect(await page.locator('.wall .title').evaluateAll((titles) => titles.filter((title) => title.scrollWidth > title.clientWidth).map((title) => title.textContent))).toEqual([]);
  });
}

test('a long ticket of one’s own makes the stand longer than the window, and covers nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await service(page, () => answers.find(({ response }) => response.verdict?.label === 'HIGH-RISK').response);
  await page.goto('/#own');
  await page.getByLabel('Description').fill('We want to buy an AI service that reads the CVs of everyone who applies and gives each person a score. '.repeat(12));
  await page.getByRole('button', { name: 'Check this ticket' }).click();
  await expect(status(page)).toHaveText(LIVE);
  expect((await page.locator('.stand').boundingBox()).height).toBeGreaterThan(650);
  await page.setViewportSize({ width: 1366, height: 1400 });
  expect(await page.evaluate(faultsOfStand)).toEqual([]);
});

for (const [size, viewport] of [['a laptop', { width: 1280, height: 720 }], ['a phone', PHONE]]) {
  test(`no accessibility problems, no sideways scrolling and no verdict cut off on ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await service(page, (request) => answerTo(request) ?? answerToBacklog(request));
    for (const hash of ['#mood', '#epic', '#loan', '#chatbot', '#own', '#quiz', '#xray']) {
      await page.goto(`/${hash}`);
      if (hash === '#xray') await runXray(page);
      else if (!['#own', '#quiz'].includes(hash)) await expect(status(page)).toHaveText(LIVE);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map(({ id, nodes }) => ({ hash, id, targets: nodes.map(({ target }) => target.join(' ')) }))).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const hidden = await page.getByTestId('actpath-verdict').evaluateAll((boxes) => boxes.map((box) => box.scrollHeight - box.clientHeight));
      expect(Math.max(0, ...hidden)).toBeLessThanOrEqual(1);
    }
  });
}
