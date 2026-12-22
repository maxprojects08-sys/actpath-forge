// The way from screen to screen: the box, a question, the answer, and Back and Forward between them.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { BACKLOG } from '../backlog.js';
import { EPICS, OWN } from '../tickets.js';
import { answers, answerTo, answerToBacklog, box, check, example, hold, LIVE, parts, PHONE_WITH_BARS, said, screen, SILENT, service, status, verdictOf, word } from './helpers.js';

const TEXT = 'An AI that ranks people who want to work for us.';
const OTHER = 'An AI that writes the texts for our product pages.';
/** A round of the quiz begins with this case, which is the headline of its screen. */
const FIRST_CASE = 'A call centre uses webcams and voice recognition to track its employees’ emotions, such as anger.';
const QUESTION = answers.find(({ response }) => response.question?.id === 'role').response;
const headline = (page) => page.locator('main h1:visible');
const shows = (page, name) => expect(screen(page)).toHaveAttribute('data-screen', name);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const another = (page) => page.getByRole('link', { name: 'Check another ticket' }).first();
const top = (page) => expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
/** Writes down what the page shows from now on: its screen and its headline, each time one of them changes. */
const film = (page) => page.evaluate(() => {
  const shots = [];
  window.film = shots;
  const look = () => {
    const title = [...document.querySelectorAll('main h1')].find((node) => node.getClientRects().length)?.textContent.trim();
    const shot = `${document.querySelector('.page').dataset.screen}: ${title}`;
    if (shots.at(-1) !== shot) shots.push(shot);
  };
  look();
  new MutationObserver(look).observe(document.querySelector('#page'), { childList: true, subtree: true, attributes: true, characterData: true });
});
const filmed = (page) => page.evaluate(() => window.film);
const HOME = 'home: Is your AI legal in the EU?';

test('Back leads to the text in the box, and Forward to the same answer, which nobody asks for again', async ({ page }) => {
  const asked = await service(page, () => verdictOf('HIGH-RISK'));
  await page.goto('/');
  await film(page);
  await check(page, TEXT);
  await expect(headline(page)).toHaveText('High-risk');
  await expect(page).toHaveURL(/#answer$/);
  await page.goBack();
  await shows(page, 'home');
  await expect(box(page)).toHaveValue(TEXT);
  await page.goForward();
  await expect(headline(page)).toHaveText('High-risk');
  await expect(page.locator('.ticket')).toContainText(TEXT);
  await expect(status(page)).toHaveText(LIVE);
  expect(await filmed(page)).toEqual([HOME, 'result: High-risk', HOME, 'result: High-risk']);
  expect(asked).toHaveLength(1);
});

test('“Check another ticket” leads to an empty box, and “Edit the text” to one with the text', async ({ page }) => {
  await service(page, () => verdictOf('MINIMAL'));
  await page.goto('/');
  await check(page, TEXT);
  await shows(page, 'result');
  await another(page).click();
  await expect(box(page)).toHaveValue('');
  await expect(box(page)).toBeFocused();
  await page.goBack();
  await shows(page, 'result');
  await button(page, 'Edit the text').click();
  await expect(box(page)).toHaveValue(TEXT);
  await expect(box(page)).toBeFocused();
  // The same text once more is a check like any other.
  await button(page, 'Check this ticket').click();
  await expect(headline(page)).toHaveText('Minimal risk');
  await page.goto('/#mood');
  await button(page, 'Edit the text').click();
  await expect(box(page)).toHaveValue(example('mood').description);
});

test('until the answer is there, the first screen stays as it is, and a second click changes nothing', async ({ page }) => {
  const held = hold();
  const asked = await service(page, async (request) => { await held.reply(request); return verdictOf('TRANSPARENCY'); });
  await page.goto('/');
  await button(page, 'More examples').click();
  await film(page);
  await box(page).fill(TEXT);
  await button(page, 'Check this ticket').dblclick();
  await expect(button(page, 'Checking…')).toBeFocused();
  await expect(box(page)).toHaveValue(TEXT);
  await expect(box(page)).not.toBeEditable();
  await expect(button(page, 'Fewer examples')).toBeVisible();
  await expect(said(page)).toHaveText('Checking…');
  await expect(box(page)).toHaveAccessibleDescription('Still checking. The first check can take a few seconds.');
  await page.keyboard.press('Enter');
  held.release();
  await expect(headline(page)).toHaveText('Transparency duties');
  await expect(headline(page)).toBeFocused();
  expect(await filmed(page)).toEqual([HOME, 'result: Transparency duties']);
  expect(asked).toHaveLength(1);
  await page.goBack();
  await expect(box(page)).toBeEditable();
});

test('a new text never shows the answer to the last one', async ({ page }) => {
  const held = hold(({ description }) => description.includes(OTHER));
  await service(page, async (request) => { await held.reply(request); return verdictOf(request.description.includes(OTHER) ? 'MINIMAL' : 'HIGH-RISK'); });
  await page.goto('/');
  await check(page, TEXT);
  await expect(headline(page)).toHaveText('High-risk');
  await another(page).click();
  await shows(page, 'home');
  await film(page);
  await check(page, OTHER);
  await expect(button(page, 'Checking…')).toBeVisible();
  held.release();
  await expect(headline(page)).toHaveText('Minimal risk');
  await expect(page.locator('.ticket')).toContainText(OTHER);
  await expect(page.locator('.moved')).toHaveCount(0);
  expect(await filmed(page)).toEqual([HOME, 'result: Minimal risk']);
});

test('nobody has to wait: the menu leads back to the box with the text, which can be changed and checked', async ({ page }) => {
  const held = hold(({ description }) => description.includes(TEXT));
  await service(page, async (request) => { await held.reply(request); return verdictOf(request.description.includes(TEXT) ? 'HIGH-RISK' : 'MINIMAL'); });
  await page.goto('/');
  await check(page, TEXT);
  await expect(button(page, 'Checking…')).toBeVisible();
  await parts(page).getByRole('link', { name: 'Check a ticket' }).click();
  await expect(box(page)).toBeEditable();
  await expect(box(page)).toHaveValue(TEXT);
  await check(page, OTHER);
  await expect(headline(page)).toHaveText('Minimal risk');
  await film(page);
  held.release();
  await expect(status(page)).toHaveText(LIVE);
  await expect(page.locator('.ticket')).toContainText(OTHER);
  expect(await filmed(page)).toEqual(['result: Minimal risk']);
});

test('an answer that comes when the visitor is already elsewhere takes nobody back, and Back finds it', async ({ page }) => {
  const held = hold(({ description }) => description.includes(TEXT));
  await service(page, async (request) => { await held.reply(request); return answerTo(request) ?? verdictOf('HIGH-RISK'); });
  await page.goto('/');
  await check(page, TEXT);
  await parts(page).getByRole('link', { name: 'Quiz' }).click();
  await shows(page, 'quiz');
  await film(page);
  held.release();
  await page.goto('/#summary');
  await expect(headline(page)).toHaveText('Minimal risk');
  await expect(status(page)).toHaveText(LIVE);
  await page.goBack();
  await page.goBack();
  await expect(headline(page)).toHaveText('High-risk');
  await expect(page.locator('.ticket')).toContainText(TEXT);
  expect((await filmed(page)).slice(0, 2)).toEqual([`quiz: ${FIRST_CASE}`, 'result: Minimal risk']);
});

test('a text that is one of the examples opens that example', async ({ page }) => {
  await service(page, (request) => answerTo(request) ?? verdictOf('HIGH-RISK'));
  await page.goto('/');
  await check(page, TEXT);
  await expect(headline(page)).toHaveText('High-risk');
  await another(page).click();
  const typed = ` ${example('summary').description}\n`;
  await check(page, typed);
  await expect(page).toHaveURL(/#summary$/);
  await expect(page.locator('.ticket h2')).toHaveText(example('summary').summary);
  await expect(headline(page)).toHaveText('Minimal risk');
  await expect(button(page, example('summary').change.ask)).toBeVisible();
  await page.goBack();
  await expect(box(page)).toHaveValue(typed);
});

test('when the service is down, the page says so, and there are two ways on', async ({ page }) => {
  let down = true;
  await service(page, () => (down ? null : verdictOf('HIGH-RISK')));
  await page.goto('/');
  await check(page, TEXT);
  await expect(headline(page)).toHaveText('No answer', { timeout: 20_000 });
  await expect(page.locator('.because')).toHaveText(/the ActPath service/i);
  await expect(headline(page)).toBeFocused();
  await expect(page.locator('.question')).not.toContainText('Forge');
  await expect(page.locator('.ways button')).toHaveText(['Try again', 'Edit the text']);
  await button(page, 'Edit the text').click();
  await expect(box(page)).toHaveValue(TEXT);
  await page.goBack();
  down = false;
  await button(page, 'Try again').press('Enter');
  await expect(headline(page)).toHaveText('High-risk');
  await expect(headline(page)).toBeFocused();
  await expect(status(page)).toHaveText(LIVE);
});

test('an example keeps its recorded answer when the service is down, and says so', async ({ page }) => {
  await service(page, () => null);
  await page.goto('/#assign');
  await expect(headline(page)).toHaveText('High-risk');
  await expect(status(page)).toHaveText(SILENT, { timeout: 20_000 });
});

test('a text without AI is not sent, unless the visitor wants it checked anyway', async ({ page }) => {
  const asked = await service(page, () => verdictOf('MINIMAL'));
  await page.goto('/');
  await check(page, 'This feature does not use AI. Two recruiters read every application.');
  await expect(headline(page)).toHaveText('No AI system described');
  await expect(page.locator('.because')).toHaveText('This text does not say that it uses AI, and the AI Act is only about AI.');
  expect(asked).toEqual([]);
  await expect(page.locator('.ways button')).toHaveText(['It does use AI, check it', 'Edit the text']);
  await button(page, 'It does use AI, check it').click();
  await expect(headline(page)).toHaveText('Minimal risk');
  expect(asked).toHaveLength(1);
});

test('a text about something else is not asked who built “the AI”, until the visitor wants it checked anyway', async ({ page }) => {
  // What the service sends when the only words it has read are the title that this page adds.
  await service(page, ({ description }) => ({ ...QUESTION, system: { ...QUESTION.system, understood: [{ phrase: description.toLowerCase().slice(0, 30) }] } }));
  await page.goto('/');
  await check(page, 'Move the printers to the second floor.');
  await expect(headline(page)).toHaveText('No AI system described');
  await expect(page.locator('.ways button')).toHaveText(['It does use AI, check it', 'Edit the text']);
  await button(page, 'It does use AI, check it').click();
  await expect(headline(page)).toHaveText(QUESTION.question.question);
  await expect(headline(page)).toBeFocused();
  await another(page).click();
  await check(page, 'An AI that sorts our screws by size.');
  await expect(headline(page)).toHaveText(QUESTION.question.question);
});

test('a text that is not in English gets no low verdict, but a way to write it again', async ({ page }) => {
  await service(page, () => verdictOf('MINIMAL'));
  await page.goto('/');
  const french = 'Nous voulons un outil qui résume les longs fils de discussion pour notre équipe.';
  await check(page, french);
  await expect(headline(page)).toHaveText('No verdict yet');
  await expect(page.locator('.because')).toHaveText('This text does not look like English, so ActPath may have missed something.');
  await expect(screen(page)).toHaveAttribute('data-level', 'open');
  await button(page, 'Edit the text').click();
  await expect(box(page)).toHaveValue(french);
  // The same when the service asks who built "the AI" because the title of this page was all that it could read.
  await page.context().route('**/api/forge/classify', (route) => route.fulfill({ json: { ...QUESTION, system: { ...QUESTION.system, understood: [{ phrase: `ai tool\n\nnotre` }] } } }));
  await check(page, `Notre équipe : ${french}`);
  await expect(headline(page)).toHaveText('No verdict yet');
  await expect(page.locator('.ways button')).toHaveText(['Edit the text']);
});

test('an answer without a verdict says so and can be checked again', async ({ page }) => {
  let empty = true;
  await service(page, () => (empty ? { ...verdictOf('MINIMAL'), verdict: null } : verdictOf('MINIMAL')));
  await page.goto('/');
  await check(page, TEXT);
  await expect(headline(page)).toHaveText('No answer');
  empty = false;
  await button(page, 'Check again').click();
  await expect(headline(page)).toHaveText('Minimal risk');
});

test('a missing fact is asked for, and an answer shows at once that it was pressed', async ({ page }) => {
  const held = hold(({ role }) => Boolean(role));
  await service(page, async (request) => { await held.reply(request); return request.role ? verdictOf('HIGH-RISK') : QUESTION; });
  await page.goto('/');
  await check(page, 'A tool that decides who gets a phone contract.');
  await shows(page, 'question');
  await expect(headline(page)).toHaveText(QUESTION.question.question);
  await expect(headline(page)).toBeFocused();
  await expect(page.locator('.question + .wide .ticket')).toContainText('A tool that decides who gets a phone contract.');
  const [first, second] = [0, 1].map((i) => page.locator('.question .next button').nth(i));
  await second.click();
  await expect(second).toHaveAttribute('data-pressed', '');
  await expect(first).toHaveAttribute('aria-disabled', 'true');
  await expect(status(page)).toHaveText('Checking…');
  await expect(said(page)).toHaveText('Checking…');
  await first.click({ force: true });
  await expect(second).toHaveAttribute('data-pressed', '');
  held.release();
  await expect(headline(page)).toHaveText('High-risk');
  await expect(headline(page)).toBeFocused();
  // Back and Forward keep the answered question.
  await page.goBack();
  await shows(page, 'home');
  await page.goForward();
  await expect(headline(page)).toHaveText('High-risk');
});

test('the question about who built the AI helps a visitor who only tries an idea', async ({ page }) => {
  await service(page, () => QUESTION);
  await page.goto('/');
  await check(page, TEXT);
  await expect(page.getByText('Just trying out an idea? Choose the second one. You can change it later.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^We provide the general-purpose AI model itself/ })).toContainText('Only for makers of models like GPT or Claude.');
  // Nothing is answered yet, and nothing in the text has decided anything.
  await expect(page.getByText(/^Answered/)).toHaveCount(0);
  await expect(page.locator('.ticket mark')).toHaveCount(0);
  await expect(page.locator('.ticket')).toContainText('Your text');
  await expect(page.locator('.ticket')).not.toContainText(OWN.key);
});

test('a question that explains itself first asks in one sentence', async ({ page }) => {
  const [first, second] = ['Your text reads as if no AI system is in use here.', 'Is there an AI system that you use or plan to build?'];
  await service(page, () => ({ ...QUESTION, question: { ...QUESTION.question, id: 'real_system', question: `${first} ${second}` } }));
  await page.goto('/');
  await check(page, TEXT);
  await expect(headline(page)).toHaveText(second);
  await expect(page.locator('.question .lead')).toHaveText(first);
});

test('a click in the middle of a change of screen counts, on the new screen and on the card that travels', async ({ page }) => {
  await service(page, () => verdictOf('HIGH-RISK'));
  await page.goto('/');
  await check(page, TEXT);
  await shows(page, 'result');
  /** Stops the change halfway and clicks on the place where the part will be. */
  const clickHalfway = async (go, part) => {
    await page.evaluate(() => {
      const start = document.startViewTransition;
      document.startViewTransition = function begin(update) {
        const change = start.call(document, update);
        window.halfway = change.ready.then(() => document.getAnimations().filter(({ effect }) => effect.pseudoElement?.startsWith('::view')).forEach((one) => { one.pause(); one.currentTime = 100; }));
        document.startViewTransition = start;
        return change;
      };
      window.halfway = null;
    });
    await go();
    await page.waitForFunction(() => window.halfway?.then(() => true));
    const { x, y, width, height } = await part.boundingBox();
    await page.mouse.click(x + width / 2, y + height / 2);
  };
  await clickHalfway(() => another(page).click(), page.locator('.examples button').nth(1));
  await expect(box(page)).not.toHaveValue('');
  await clickHalfway(() => page.goBack(), button(page, 'Edit the text'));
  await shows(page, 'home');
  await expect(box(page)).toHaveValue(TEXT);
});

test('several questions come one after the other, and the answers can be taken back', async ({ page }) => {
  const next = { status: 'needs_input', question: { id: 'human_final_decision', question: 'Does a person make the final decision?', options: [{ value: 'yes', label: 'Yes, always', facts: { human_final_decision: true } }, { value: 'no', label: 'No', facts: { human_final_decision: false } }] } };
  await service(page, (request) => (!request.role ? QUESTION : request.answers ? verdictOf('HIGH-RISK') : next));
  await page.goto('/');
  await check(page, TEXT);
  await expect(page.locator('.given')).toHaveCount(0);
  await button(page, 'We use an AI built by someone else').dblclick();
  await expect(headline(page)).toHaveText(next.question.question);
  await expect(headline(page)).toBeFocused();
  await button(page, 'Change answers').click();
  await expect(headline(page)).toHaveText(QUESTION.question.question);
  await expect(headline(page)).toBeFocused();
  await expect(page.locator('.given')).toHaveCount(0);
  await button(page, 'We use an AI built by someone else').click();
  await button(page, 'Yes, always').click();
  await expect(headline(page)).toHaveText('High-risk');
  await expect(headline(page)).toBeFocused();
});

test('every address opens its own screen, and any other one the box', async ({ page }) => {
  await service(page, (request) => answerTo(request) ?? answerToBacklog(request));
  for (const [address, shown, title] of [['', 'home', 'Is your AI legal in the EU?'], ['#own', 'home', 'Is your AI legal in the EU?'], ['#mood', 'result', 'Possibly prohibited'], ['#loan', 'question', QUESTION.question.question],
    ['#xray', 'xray', 'What AI is hiding in this backlog?'], ['#quiz', 'quiz', FIRST_CASE], ['#HR-83', 'result', 'Possibly prohibited'], [`#${EPICS[0].id}`, 'result', 'High-risk'],
    ['#no-such-ticket', 'home', 'Is your AI legal in the EU?'], ['#%', 'home', 'Is your AI legal in the EU?'], ['?from=devpost#%E0%A4%A', 'home', 'Is your AI legal in the EU?']]) {
    await page.goto('about:blank');
    await page.goto(`/${address}`);
    await shows(page, shown);
    await expect(headline(page)).toHaveText(title);
  }
});

test('after a reload the answer to one’s own text is gone, and the address does not claim one', async ({ page }) => {
  await service(page, () => verdictOf('HIGH-RISK'));
  await page.goto('/');
  await check(page, TEXT);
  await shows(page, 'result');
  await page.reload();
  await shows(page, 'home');
  await expect(box(page)).toBeVisible();
  await expect(page).toHaveURL(/#own$/);
  await expect(page).toHaveTitle('Is your AI legal in the EU? | ActPath');
  await expect(page.getByText('Your text is not stored, so a reload empties the box.')).toBeVisible();
});

test('an address with a screen of its own never shows the first one, however late the script comes', async ({ page }) => {
  await service(page);
  let deliver;
  const wanted = new Promise((resolve) => { deliver = resolve; });
  await page.route('**/demo/app.js', async (route) => { await wanted; await route.continue(); });
  await page.goto('/#mood', { waitUntil: 'commit' });
  await expect(page.locator('.home h1')).toBeAttached();
  await expect(page.locator('.home h1')).toBeHidden();
  await expect(page.locator('.brand')).toBeVisible();
  await film(page);
  deliver();
  await expect(headline(page)).toHaveText('Possibly prohibited');
  await expect(headline(page)).toBeVisible();
});

test('the menu and the logo keep what is not checked yet, and bring an empty box after an answer', async ({ page }) => {
  await service(page, () => verdictOf('HIGH-RISK'));
  await page.goto('/');
  await box(page).fill('Half of a');
  await parts(page).getByRole('link', { name: 'Check a ticket' }).click();
  await page.locator('.brand').click();
  await expect(box(page)).toHaveValue('Half of a');
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await shows(page, 'xray');
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await shows(page, 'xray');
  await parts(page).getByRole('link', { name: 'Check a ticket' }).click();
  await expect(box(page)).toHaveValue('Half of a');
  await check(page, TEXT);
  await shows(page, 'result');
  await page.locator('.brand').click();
  await shows(page, 'home');
  await expect(box(page)).toHaveValue('');
});

test('each new screen starts at its top, with the keyboard on its headline, its title and one announcement', async ({ page }) => {
  await service(page, (request) => answerTo(request) ?? verdictOf('HIGH-RISK'));
  await page.goto('/');
  await check(page, TEXT);
  await expect(headline(page)).toBeFocused();
  await expect(page).toHaveTitle('High-risk: your own ticket | ActPath');
  await expect(said(page)).toContainText('High-risk: your own ticket.');
  expect(page.url()).not.toContain('ranks');
  await parts(page).getByRole('link', { name: 'Quiz' }).click();
  await expect(headline(page)).toBeFocused();
  await expect(page).toHaveTitle('Quiz | ActPath');
  await expect(said(page)).toHaveText('Quiz');
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(headline(page)).toBeFocused();
  await expect(page).toHaveTitle('Backlog X-ray | ActPath');
  await page.goto('/#mood');
  await expect(page).toHaveTitle(`Possibly prohibited: ${example('mood').summary} | ActPath`);
  const ask = button(page, example('mood').change.ask);
  await ask.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 200));
  await ask.click();
  await expect(headline(page)).toHaveText('High-risk');
  await expect(headline(page)).toBeFocused();
  await top(page);
  await expect(said(page)).toHaveText(`High-risk: ${example('mood').summary}. Allowed, with strict duties. Reading people’s emotions is on the law’s high-risk list. ActPath noticed “customers sound stressed”, Annex III point 1(c). Before: Possibly prohibited.`);
});

test('Back from a ticket of the backlog returns to the same place in the list', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await service(page, answerToBacklog);
  await page.goto('/#xray');
  await page.getByText(`See all ${BACKLOG.length} tickets`).click();
  // The list opens downwards. The place is noted when it is open.
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  const { key, description } = BACKLOG.at(-1);
  const link = page.getByRole('link', { name: new RegExp(`^${key} `) });
  await link.scrollIntoViewIfNeeded();
  const left = await page.evaluate(() => window.scrollY);
  expect(left).toBeGreaterThan(0);
  await link.click();
  await expect(page.locator('.ticket')).toContainText(description);
  await top(page);
  await page.goBack();
  await shows(page, 'xray');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left);
});

test('without JavaScript the first screen says that a check needs it, and offers nothing that does not work', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.no-script')).toContainText('Checking a ticket needs JavaScript');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Is your AI legal in the EU?');
  await expect(page.getByRole('heading', { name: 'Possibly prohibited' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Install', exact: true })).toBeVisible();
  await expect(box(page)).toBeHidden();
  await expect(page.getByRole('button')).toHaveCount(0);
  await context.close();
});

for (const [size, viewport] of [['a laptop', { width: 1280, height: 720 }], ['a small phone', { width: 320, height: 568 }]]) {
  test(`waiting, a question and no verdict have no accessibility problems and fit on ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const held = hold(({ role }) => !role);
    let reply = QUESTION;
    await service(page, async (request) => { await held.reply(request); return reply; });
    const clean = async () => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(', ')}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    };
    await page.goto('/');
    await check(page, TEXT);
    await expect(button(page, 'Checking…')).toBeVisible();
    await clean();
    held.release();
    await shows(page, 'question');
    await clean();
    reply = { ...verdictOf('MINIMAL'), verdict: null };
    await another(page).click();
    await check(page, OTHER);
    await expect(headline(page)).toHaveText('No answer');
    await clean();
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: PHONE_WITH_BARS, hasTouch: true, isMobile: true });
  test('the way back to the box puts the keyboard on the headline, so nothing covers half of the page', async ({ page }) => {
    await service(page, () => verdictOf('HIGH-RISK'));
    await page.goto('/');
    await check(page, TEXT);
    await expect(headline(page)).toHaveText('High-risk');
    await expect(headline(page)).toBeInViewport({ ratio: 1 });
    await another(page).tap();
    await expect(headline(page)).toHaveText('Is your AI legal in the EU?');
    await expect(headline(page)).toBeFocused();
    await expect(box(page)).toHaveValue('');
  });
});
