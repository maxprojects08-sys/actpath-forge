// The screen with the answer: the verdict in the band, the ticket with the words that decide, and the app's own panel under it.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { EPICS, TICKETS } from '../tickets.js';
import { answerTo, badge, box, check, example, hold, LEVELS, LIVE, NAMES, openPart, PHONE, PHONE_WITH_BARS, RECORDED, said, screen, service, SILENT, status, verdictOf, word } from './helpers.js';

const BY_OTHERS = 'We use an AI built by someone else';
const band = (page) => page.locator('.verdict');
const means = (page) => page.locator('.means');
const because = (page) => page.locator('.because');
const panel = (page) => page.getByTestId('actpath-verdict');
const PARTS = { 'How ActPath got there': 'actpath-route', 'Find a version you can ship': 'actpath-ship', 'What its epic changed': 'actpath-graph-impact', 'The law behind the verdict': 'actpath-penalty', 'What applies on another date': 'actpath-date-what-if' };
/** Opens an example at its verdict. One of them has a question first. */
async function openVerdict(page, id) {
  await page.goto(`/#${id}`);
  if (example(id)?.expect.question) await page.getByRole('button', { name: BY_OTHERS }).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'result');
}
/** The service with an answer for every text, also for the versions that ActPath tries by itself. */
const willing = (page) => service(page, (request) => answerTo(request) ?? verdictOf('MINIMAL'));

for (const ticket of TICKETS) {
  test(`${ticket.id}: the verdict, its sign, the words behind it with their article, and one change`, async ({ page }) => {
    await service(page);
    await openVerdict(page, ticket.id);
    const { label, provision } = ticket.expect.then ?? ticket.expect;
    await expect(word(page)).toHaveText(NAMES[label]);
    await expect(screen(page)).toHaveAttribute('data-level', LEVELS[label]);
    await expect(band(page).locator('.sign.large')).toBeVisible();
    await expect(page).toHaveTitle(`${NAMES[label]}: ${ticket.summary} | ActPath`);
    if (provision) {
      const decided = page.locator('.ticket mark b').first();
      await expect(decided).toBeVisible();
      await expect(because(page)).toContainText(`“${await decided.textContent()}”, ${provision}`);
    } else await expect(page.locator('.ticket mark')).toHaveCount(0);
    // The app agrees, and nobody reads the same verdict in two headlines.
    await expect(badge(page)).toHaveText(NAMES[label]);
    await expect(page.getByRole('heading', { name: NAMES[label], exact: true })).toHaveCount(1);
    await expect(panel(page)).toBeVisible();

    const after = ticket.change.expect;
    await page.getByRole('button', { name: ticket.change.ask }).click();
    await expect(page.locator('.ticket')).toContainText((ticket.change.linked ?? ticket.change).description);
    await expect(word(page)).toHaveText(NAMES[after.label]);
    await expect(badge(page)).toHaveText(NAMES[after.label]);
    await expect(screen(page)).toHaveAttribute('data-level', LEVELS[after.label]);
    await expect(page.locator('.moved')).toHaveText(`Before: ${NAMES[label]}`);
    await expect(page.locator('.version')).toHaveText('Changed text');
    await page.getByRole('button', { name: 'Back to the original ticket' }).click();
    await expect(page.locator('.ticket')).toContainText((ticket.linked ?? ticket).description);
    if (ticket.expect.question) await expect(screen(page)).toHaveAttribute('data-screen', 'question');
    else await expect(word(page)).toHaveText(NAMES[label]);
    await expect(page.locator('.moved, .version')).toHaveCount(0);
  });
}

for (const [size, viewport] of Object.entries({ 'a laptop': { width: 1280, height: 720 }, 'a phone': PHONE_WITH_BARS })) {
  test(`on ${size}, an example has its recorded answer at once and says so, and nothing moves when the live one takes its place`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const { release, reply } = hold();
    await service(page, reply);
    await page.goto('/#assign');
    await expect(word(page)).toHaveText('High-risk');
    await expect(status(page)).toHaveText(RECORDED);
    await expect(page.getByText('Provider duties (20)')).toBeVisible();
    const place = async () => [(await page.locator('.ticket').boundingBox()).y, (await panel(page).boundingBox()).y];
    const before = await place();
    release();
    await expect(status(page)).toHaveText(LIVE);
    expect(await place()).toEqual(before);
  });
}

test('while the answer to a new fact is on its way, the last one is faded and cannot be pressed', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await service(page, async (request) => { if (answerTo(request)) return answerTo(request); await held; return verdictOf('HIGH-RISK'); });
  await page.goto('/#summary');
  await expect(status(page)).toHaveText(LIVE);
  await page.getByRole('button', { name: /Is something missing/ }).click();
  await page.getByRole('button', { name: /^It helps choose who gets a job/ }).click();
  await expect(page.locator('.answer[data-faded]')).toHaveAttribute('inert', '');
  release();
  await expect(word(page)).toHaveText('High-risk');
  await expect(page.locator('.answer[data-faded]')).toHaveCount(0);
  await expect(page.getByText(/^You told us:/)).toBeVisible();
});

test('a work item without a recorded answer says that it is being checked', async ({ page }) => {
  const { release, reply } = hold();
  await service(page, async (request) => { await reply(request); return verdictOf('HIGH-RISK'); });
  await page.goto('/#HR-83');
  await expect(word(page)).toHaveText('Checking…');
  await expect(screen(page)).toHaveAttribute('data-level', 'open');
  await expect(page.locator('.ticket mark')).toHaveCount(0);
  await expect(page.locator('.panel')).toBeHidden();
  release();
  await expect(word(page)).toHaveText('High-risk');
  await expect(status(page)).toHaveText(LIVE);
});

test('when the service does not reply, an example keeps its recorded answer and says so', async ({ page }) => {
  await service(page, () => null);
  await page.goto('/#assign');
  await expect(status(page)).toHaveText(SILENT, { timeout: 15_000 });
  await expect(word(page)).toHaveText('High-risk');
  await expect(page.getByText('Provider duties (20)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
});

test('when the service does not reply to a visitor’s own text, the page says why, and one button tries again', async ({ page }) => {
  let down = true;
  await service(page, () => (down ? null : verdictOf('HIGH-RISK')));
  await page.goto('/');
  await check(page, 'An AI that ranks job applicants.');
  await expect(word(page)).toHaveText('No answer', { timeout: 15_000 });
  await expect(because(page)).toHaveText(/ActPath service/);
  await expect(page.getByRole('main')).not.toContainText('Forge');
  await expect(page.locator('.panel')).toBeHidden();
  down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(word(page)).toHaveText('High-risk');
  await expect(status(page)).toHaveText(LIVE);
});

test('the panel starts with what the verdict means and keeps everything that only it says', async ({ page }) => {
  await service(page);
  await page.goto('/#mood');
  await expect(panel(page).getByText(/^This use may be banned in the EU under Article 5/)).toBeVisible();
  await expect(panel(page).getByText('Potentially prohibited practice, Article 5')).toBeVisible();
  await expect(panel(page).getByText('Graph-checked')).toBeVisible();
  await expect(page.getByTestId('actpath-fact-role')).toContainText('Deployer');
  await expect(page.getByTestId('actpath-fact-fine')).toContainText('€35 million');
  // The band has said these.
  await expect(badge(page)).toBeHidden();
  await expect(page.getByTestId('actpath-prohibited')).toBeHidden();
  await expect(page.getByTestId('actpath-because')).toBeHidden();
  await page.goto('/#assign');
  await expect(panel(page).getByText(/^Strict duties apply before and while this system is used/)).toBeVisible();
  await expect(panel(page)).toContainText('2 Dec 2027');
  // Without deciding words, the app's reason is the only one.
  await page.goto('/#summary');
  await expect(means(page)).toHaveText('ActPath found nothing in this text that is on the AI Act’s lists, so only the general duties apply.');
  await expect(because(page)).toHaveCount(0);
  await expect(page.getByTestId('actpath-because')).toBeVisible();
});

test('the band says what the verdict means, why, and which words led there', async ({ page }) => {
  await service(page);
  for (const [id, meaning, reason] of [
    ['mood', 'It may be banned in the EU. Stop until a lawyer has checked it.', 'Reading emotions at work or school is on the law’s list of banned practices. ActPath noticed “agents sound stressed”, Article 5(1)(f)'],
    ['epic', 'Allowed, with strict duties.', 'Choosing job applicants is on the law’s high-risk list. ActPath noticed “ranks job applicants”, Annex III point 4(a)'],
    ['chatbot', 'Allowed, if people know it is AI.', 'ActPath noticed “Rovo chatbot”, Article 50(1)'],
  ]) {
    await page.goto(`/#${id}`);
    await expect(means(page)).toHaveText(meaning);
    await expect(because(page)).toContainText(reason);
  }
});

/** What the service says about a text in which it found nothing on the law's lists. `facts` is what it understood. */
const nothingFound = (...facts) => { const answer = verdictOf('MINIMAL'); return { ...answer, system: { ...answer.system, understood: facts.map((fact) => ({ fact, phrase: 'some words' })) } }; };
test('a text in which nothing was found gets no green sign, but a way to say more', async ({ page }) => {
  let facts = [];
  await service(page, () => nothingFound(...facts));
  for (const [text, understood] of [['killer robot with AI', ['Machines, robots and lifts']], ['AI fires people', []], ['an AI that spies on my wife', ['You use an AI built by someone else', 'An everyday tool that does not decide about people']]]) {
    facts = understood;
    await page.goto('/');
    await check(page, text);
    await expect(word(page)).toHaveText('Nothing found yet');
    await expect(means(page)).toHaveText('ActPath found nothing in this text that is on the AI Act’s lists. Say who the AI affects and what it decides, and check again.');
    await expect(screen(page)).toHaveAttribute('data-level', 'open');
    await expect(page).toHaveTitle('Nothing found yet: your own ticket | ActPath');
    // "No specific duties" would sound like a yes, so it waits behind a button.
    const fold = page.getByRole('button', { name: 'What applies if nothing else is added' });
    await expect(page.getByTestId('actpath-verdict')).toBeHidden();
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('actpath-verdict')).toBeVisible();
    await page.getByRole('button', { name: 'Add a detail' }).click();
    await expect(box(page)).toHaveValue(text);
    await expect(box(page)).toBeFocused();
    // Ready to write on, at the end of the text.
    expect(await box(page).evaluate(({ selectionStart, selectionEnd }) => [selectionStart, selectionEnd])).toEqual([text.length, text.length]);
  }
});

test('a use that the service knows to be harmless stays green', async ({ page }) => {
  await service(page, () => nothingFound('You build the AI, or have it built, under your name', 'Email spam filtering'));
  await page.goto('/');
  await check(page, 'We are building an AI that filters spam.');
  await expect(word(page)).toHaveText('Minimal risk');
  await expect(screen(page)).toHaveAttribute('data-level', 'minimal');
  await expect(page.getByRole('button', { name: 'Add a detail' })).toHaveCount(0);
});

test('who uses a chatbot reads what its builder has to do', async ({ page }) => {
  const answer = nothingFound('You use an AI built by someone else', 'Chatbot or virtual assistant');
  await service(page, () => ({ ...answer, verdict: { ...answer.verdict, triggers: [{ quote: 'a bot that calls', phrase: 'bot', provision: 'Article 50(1)' }] } }));
  await page.goto('/');
  await check(page, 'We use a bot that calls customers with an AI voice.');
  await expect(word(page)).toHaveText('Minimal risk');
  await expect(means(page)).toHaveText('The company that built it has to make sure that people are told it is an AI. Ask them how.');
});

test('a use that another law forbids gets a stop sign and that law’s reason, and nothing that sounds like a yes', async ({ page }) => {
  const other = { title: 'No green light: secretly watching people can be a crime', text: 'The AI Act has no risk level for this, so this check cannot approve it.' };
  const answer = nothingFound();
  await service(page, () => ({ ...answer, verdict: { ...answer.verdict, label: 'OUT OF SCOPE', plain_label: other.title, triggers: [] }, other_law: other, duties: [], duty_count: 0, duty_ids: [] }));
  await page.goto('/');
  await check(page, 'An AI that films my flatmate in secret.');
  await expect(word(page)).toHaveText(other.title);
  await expect(word(page)).toBeFocused();
  await expect(means(page)).toHaveText(other.text);
  await expect(screen(page)).toHaveAttribute('data-level', 'stop');
  await expect(page).toHaveTitle('Another law forbids this: your own ticket | ActPath');
  await expect(page.locator('.ticket')).toContainText('An AI that films my flatmate in secret.');
  // No risk level, no duties, no version that can ship and no word of approval.
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('main')).not.toContainText(/Minimal risk|Outside the AI Act|can ship/i, { useInnerText: true });
  await expect(page.locator('main').getByRole('link', { name: 'Check another ticket' })).toHaveCount(2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('a change goes back to the top, to the new verdict, and the new words are underlined', async ({ page }) => {
  await page.setViewportSize(PHONE_WITH_BARS);
  await service(page);
  await openVerdict(page, 'chatbot');
  await expect(page.locator('.ticket ins')).toHaveCount(0);
  await page.getByRole('button', { name: example('chatbot').change.ask }).click();
  await expect(word(page)).toHaveText('High-risk');
  await expect(word(page)).toBeInViewport({ ratio: 1 });
  await expect(word(page)).toBeFocused();
  await expect(page.locator('.moved')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect((await page.locator('.ticket ins').allTextContents()).join('')).toBe('and scores the performance of each employee who asks');
  await expect(said(page)).toHaveText(/^High-risk: .* Before: Transparency duties\.$/);
  await page.getByRole('button', { name: 'Back to the original ticket' }).click();
  await expect(word(page)).toHaveText('Transparency duties');
  await expect(page.locator('.ticket ins')).toHaveCount(0);
});

test('"Edit the text" goes back to the box with that text, and the new text gets its own answer', async ({ page }) => {
  const asked = await service(page, (request) => answerTo(request) ?? verdictOf('TRANSPARENCY'));
  await page.goto('/#summary');
  await expect(status(page)).toHaveText(LIVE);
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'home');
  await expect(box(page)).toHaveValue(example('summary').description);
  const mine = 'We are building an AI that answers the questions of our customers.';
  await check(page, mine);
  await expect(word(page)).toHaveText('Transparency duties');
  await expect(page.locator('.ticket .text')).toContainText(mine);
  expect(asked.at(-1).description).toContain(mine);
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await expect(box(page)).toHaveValue(mine);
});

test('the words that decide are marked in the epic, and the panel shows what the epic changed', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#epic');
  const { linked } = example('epic');
  await expect(page.locator('.linked mark b')).toHaveText('ranks job applicants');
  await expect(page.locator('.ticket .text mark')).toHaveCount(0);
  await expect(status(page)).toHaveText(LIVE);
  // Checked without the epic only for a visitor who asks what it changed.
  expect(asked).toHaveLength(1);
  await openPart(page, 'What its epic changed');
  const impact = page.getByTestId('actpath-graph-impact');
  // The app keeps a key on one line with an invisible character after its hyphen.
  await expect(impact).toContainText(`Its epic ${linked.key.replace('-', '-\u2060')} does.`);
  await expect(impact).toContainText('Without the Teamwork Graph, this check would have said Minimal risk.');
  expect(asked.map(({ description }) => description.includes(linked.description))).toEqual([true, false]);
  await expect(page.getByTestId('actpath-graph-in-check')).toBeVisible();
  await expect(page.getByTestId('actpath-graph-publish')).toHaveCount(0);
});

test('the epic that decided can be opened, gets the verdict by itself, and Back returns to the ticket', async ({ page }) => {
  await service(page);
  await page.goto('/#epic');
  const [epic] = EPICS;
  await page.locator('.linked').getByRole('link', { name: epic.summary }).click();
  await expect(page.locator('.ticket .text')).toContainText(epic.description);
  await expect(page.locator('.linked')).toHaveCount(0);
  await expect(word(page)).toHaveText(NAMES[epic.expect.label]);
  await expect(page.locator('.ticket .text mark b').first()).toBeVisible();
  await page.goBack();
  await expect(page.locator('.linked')).toContainText(epic.description);
});

test('everything else is closed, and each part opens and closes with its button', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await willing(page);
  await page.goto('/#epic');
  await expect(page.locator('.more h3 button')).toHaveText(Object.keys(PARTS));
  await expect(page.getByRole('tab')).toHaveCount(0);
  for (const [name, id] of Object.entries(PARTS)) {
    const button = page.locator('.more').getByRole('button', { name, exact: true });
    await expect(page.getByTestId(id)).toHaveCount(0);
    await button.click();
    await expect(page.getByTestId(id)).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await button.click();
    await expect(page.getByTestId(id)).toBeHidden();
  }
});

test('a version that can ship is found, and the chosen one is drawn in the route', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await willing(page);
  await page.goto('/#mood');
  await openPart(page, 'Find a version you can ship');
  await expect(page.getByText(/^Tried \d+ design changes\. \d+ lead to a version you can ship\.$/)).toBeVisible();
  // Nothing offers to post it: that needs the installed app.
  await expect(page.getByRole('button', { name: /Add this version/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Choose this version' }).first().click();
  const chosen = page.getByTestId('actpath-route').getByText(/^This version: /);
  await expect(chosen).toBeInViewport({ ratio: 1 });
  // Closed and opened again, the search and the chosen version are still there.
  await openPart(page, 'How ActPath got there');
  await expect(chosen).toBeHidden();
  await openPart(page, 'How ActPath got there');
  await expect(chosen).toBeVisible();
  await expect(page.getByText(/^Tried \d+ design changes/)).toHaveCount(1);
});

test('another date is compared with today', async ({ page }) => {
  const asked = await willing(page);
  await page.goto('/#assign');
  await openPart(page, 'What applies on another date');
  const part = page.getByTestId('actpath-date-what-if');
  await expect(part.getByRole('button', { name: 'Compare with today' })).toBeDisabled();
  await part.getByLabel('Day').fill('2027-12-02');
  await part.getByRole('button', { name: 'Compare with today' }).click();
  await expect(page.getByTestId('actpath-date-comparison')).toBeVisible();
  expect(asked.at(-1).as_of).toBe('2027-12-02');
});

test('every article opens on EUR-Lex in a new tab, from the band too', async ({ page }) => {
  await service(page);
  for (const [id, article, anchor] of [['mood', 'Article 5(1)(f)', 'art_5'], ['assign', 'Annex III point 4(b)', 'anx_III'], ['chatbot', 'Article 50(1)', 'art_50']]) {
    await page.goto(`/#${id}`);
    const link = band(page).getByRole('link', { name: article });
    await expect(link).toHaveAttribute('href', new RegExp(`^https://eur-lex\\.europa\\.eu/.*#${anchor}$`));
    await expect(link).toHaveAttribute('target', '_blank');
  }
  const duties = page.getByTestId('actpath-duty').getByRole('link', { name: /^Article/ });
  for (const link of await duties.all()) await expect(link).toHaveAttribute('href', /^https:\/\/eur-lex\.europa\.eu\//);
});

test('a low verdict for a text that is not in English is not shown as a verdict', async ({ page }) => {
  await service(page, () => verdictOf('MINIMAL'));
  await page.goto('/');
  await check(page, 'Nous voulons un outil qui résume les longs fils de discussion pour notre équipe.');
  await expect(word(page)).toHaveText('No verdict yet');
  await expect(because(page)).toHaveText('This text does not look like English, so ActPath may have missed something.');
  await expect(screen(page)).toHaveAttribute('data-level', 'open');
});

test('on a phone, the verdict and the beginning of the ticket are in the first view', async ({ page }) => {
  await page.setViewportSize(PHONE_WITH_BARS);
  await service(page);
  for (const { id } of TICKETS) {
    await openVerdict(page, id);
    await expect(word(page)).toBeInViewport({ ratio: 1 });
    await expect(means(page)).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.ticket h2')).toBeInViewport({ ratio: 1 });
  }
});

test('on a touch screen, every button of the answer is easy to hit', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await willing(page);
  await page.goto('/#epic');
  await expect(status(page)).toHaveText(LIVE);
  for (const name of Object.keys(PARTS)) await openPart(page, name);
  await expect(page.getByText(/^Tried|^The deciding words are not in/)).toBeVisible();
  const low = await page.locator('main').getByRole('button').evaluateAll((all) => all.filter((node) => node.getClientRects().length && !node.matches('.skip, .because *')).map((node) => [node.textContent, node.getBoundingClientRect().height]).filter(([, height]) => height < 40));
  // The quoted words are a part of their sentence. The rows of the app's lists fill their lines, which leaves room around them.
  expect(low.filter(([text]) => !/^(Show|Hide)|details/.test(text)).map(([text]) => text)).toEqual([]);
  await context.close();
});

test('in high contrast mode the words that decide can be read, and edges show the buttons', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await service(page);
  await page.goto('/#mood');
  await expect(status(page)).toHaveText(LIVE);
  const style = (locator) => locator.evaluate((node) => { const { color, backgroundColor, borderTopWidth, borderTopStyle } = getComputedStyle(node); return { color, backgroundColor, borderTopWidth, borderTopStyle }; });
  const words = await style(page.locator('.ticket mark'));
  expect(words.color).not.toBe(words.backgroundColor);
  expect(words.backgroundColor).not.toBe((await style(page.locator('.ticket'))).backgroundColor);
  expect(await style(page.getByRole('button', { name: example('mood').change.ask }))).toMatchObject({ borderTopWidth: '1px', borderTopStyle: 'solid' });
});

for (const [size, viewport] of Object.entries({ 'a laptop': { width: 1280, height: 720 }, 'a phone': PHONE, 'a narrow phone': { width: 320, height: 568 } })) {
  test(`the answer with all its parts open has no accessibility problems and fits on ${size}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await willing(page);
    for (const id of ['mood', 'epic', 'summary']) {
      await page.goto(`/#${id}`);
      await expect(status(page)).toHaveText(LIVE);
      for (const name of await page.locator('.more h3 button').allTextContents()) await openPart(page, name);
      if (id !== 'summary') await expect(page.getByText(/^Tried|^The deciding words are not in/)).toBeVisible();
      if (id === 'epic') await expect(page.getByText('Without the Teamwork Graph, this check would have said Minimal risk.')).toBeVisible();
      // What stays in place while the visitor scrolls covers a part of some link at any moment.
      await page.addStyleTag({ content: '.top { position: static !important; }' });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map(({ id: rule, nodes }) => ({ id, rule, targets: nodes.map(({ target }) => target.join(' ')) }))).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), id).toBeLessThanOrEqual(0);
      const beyond = await page.locator('.full *').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().right - window.innerWidth));
      expect(Math.max(0, ...beyond), id).toBeLessThanOrEqual(1);
    }
  });
}

test('the quoted words show themselves in the ticket, with the mouse and with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 420 });
  await service(page);
  await page.goto('/#mood');
  await expect(status(page)).toHaveText(LIVE);
  // Counts how often the marked words light up, which is over too soon to look for.
  await page.locator('.ticket mark b').first().evaluate((node) => {
    window.lit = 0;
    new MutationObserver(() => { if (node.hasAttribute('data-shown')) window.lit += 1; }).observe(node, { attributeFilter: ['data-shown'] });
  });
  const quoted = page.getByRole('button', { name: '“agents sound stressed”: show these words in the ticket' });
  await expect(quoted).toHaveText('“agents sound stressed”');
  await expect(page.locator('.ticket mark b').first()).not.toBeInViewport();
  await quoted.click();
  await expect(page.locator('.ticket mark b').first()).toBeInViewport({ ratio: 1 });
  await expect.poll(() => page.evaluate(() => window.lit)).toBe(1);
  await quoted.press('Enter');
  await expect.poll(() => page.evaluate(() => window.lit)).toBe(2);
  await expect(page.locator('[data-shown]')).toHaveCount(0);
});

test('the sign and the word are put up once for each verdict, and not again for the live answer', async ({ page }) => {
  const { release, reply } = hold();
  await service(page, reply);
  await page.addInitScript(() => { window.started = []; document.addEventListener('animationstart', ({ animationName }) => window.started.push(animationName)); });
  await page.goto('/#mood');
  await expect(status(page)).toHaveText(RECORDED);
  const times = (name) => page.evaluate((wanted) => window.started.filter((each) => each === wanted).length, name);
  await expect.poll(() => times('verdict-strike')).toBe(1);
  await page.waitForTimeout(600);
  const rises = await times('verdict-rise');
  release();
  await expect(status(page)).toHaveText(LIVE);
  await page.waitForTimeout(300);
  expect([await times('verdict-strike'), await times('verdict-rise')]).toEqual([1, rises]);
  await page.getByRole('button', { name: example('mood').change.ask }).click();
  await expect(word(page)).toBeFocused();
  await expect.poll(() => times('verdict-rise')).toBeGreaterThan(rises);
  await expect.poll(() => times('verdict-drop')).toBe(2);
});

test('the marker sweeps over the deciding words without moving a letter, and a live answer does not start it again', async ({ page }) => {
  const live = hold();
  await service(page, live.reply);
  await page.goto('/#mood');
  const words = page.locator('.ticket mark b');
  const at = (ms) => words.evaluate((node, time) => {
    for (const animation of document.getAnimations()) { animation.pause(); animation.currentTime = time; }
    const { backgroundSize, backgroundImage, backgroundColor } = getComputedStyle(node);
    const [stroke] = backgroundSize.split(', ').slice(-1);
    return { drawn: backgroundImage === 'none' ? null : parseFloat(stroke), backgroundColor, box: JSON.stringify([...node.getClientRects(), document.querySelector('.ticket').getBoundingClientRect()]) };
  }, ms);
  await expect(words).toBeVisible();
  const [before, half, after] = [await at(300), await at(600), await at(2000)];
  expect(before.drawn).toBe(0);
  expect(half.drawn).toBeGreaterThan(10);
  expect(half.drawn).toBeLessThan(100);
  expect(after).toMatchObject({ drawn: null, backgroundColor: 'rgb(196, 22, 28)' });
  expect([before.box, half.box]).toEqual([after.box, after.box]);
  const running = () => page.locator('.ticket').evaluate((ticket) => ticket.getAnimations({ subtree: true }).filter(({ playState }) => playState !== 'finished').length);
  await page.evaluate(() => document.getAnimations().forEach((animation) => animation.finish()));
  live.release();
  await expect(status(page)).toHaveText(LIVE);
  expect(await running()).toBe(0);
  // The words answer once when the verdict points at them, and the stroke stays as it is.
  await words.evaluate((node) => node.setAttribute('data-shown', ''));
  expect(await words.evaluate((node) => node.getAnimations().filter(({ playState }) => playState === 'running').map(({ animationName }) => animationName))).toEqual(['mark-ring']);
});

test('without movement, the marks and the changed ticket are there at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await service(page);
  await page.goto('/#mood');
  await page.getByRole('button', { name: example('mood').change.ask, exact: true }).click();
  await expect(page.locator('.version')).toHaveText('Changed text');
  await expect(page.locator('.ticket ins')).toHaveCSS('text-decoration-line', 'underline');
  await expect(page.locator('.ticket mark b').first()).toHaveCSS('background-color', 'rgb(255, 203, 31)');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('with movement, a part can be opened and closed quickly, and ends as the last click wanted it', async ({ page }) => {
  await willing(page);
  await page.goto('/#mood');
  await expect(status(page)).toHaveText(LIVE);
  const button = page.locator('.more').getByRole('button', { name: 'The law behind the verdict' });
  const part = page.getByTestId('actpath-penalty');
  const cut = () => page.locator('[data-part="why"] .fold > div').evaluate((node) => getComputedStyle(node).overflow);
  await button.click();
  await expect(part).toBeVisible();
  // Once it is open, nothing cuts off a focus ring at its edge.
  await expect.poll(cut).toBe('visible');
  await button.dblclick();
  await expect.poll(cut).toBe('visible');
  await expect(part).toBeVisible();
  await button.click();
  // While it closes, the keyboard cannot get into it any more.
  await expect(page.locator('[data-part="why"] .fold')).toHaveAttribute('inert', '');
  await expect(part).toBeHidden();
  await expect(page.locator('[data-part="why"] .inside')).toHaveAttribute('hidden', '');
  // A version chosen further down leads to the route, also while that is still opening.
  await openPart(page, 'Find a version you can ship');
  await page.getByRole('button', { name: 'Choose this version' }).first().click();
  await expect(page.getByTestId('actpath-route').getByText(/^This version: /)).toBeInViewport({ ratio: 1 });
  // The button of the part ends up right under the bar.
  const top = async () => Math.round((await page.locator('[data-part="route"]').boundingBox()).y);
  await expect.poll(top).toBeLessThan(90);
  expect(await top()).toBeGreaterThanOrEqual(60);
});

test('when nothing was found, the panel does not say what the law asks, but waits behind a button', async ({ page }) => {
  await service(page, () => nothingFound());
  await page.goto('/');
  await check(page, 'killer robot with AI');
  await expect(word(page)).toHaveText('Nothing found yet');
  const button = page.locator('.panel').getByRole('button', { name: 'What applies if nothing else is added' });
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('heading', { name: 'What the law asks of you' })).toHaveCount(0);
  await expect(panel(page)).toBeHidden();
  // It is the same panel all the time, so it is not built again when it is opened.
  await panel(page).evaluate((node) => { node.dataset.same = ''; });
  await button.click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page)).toHaveAttribute('data-same', '');
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await button.click();
  await expect(panel(page)).toBeHidden();
  // A verdict about the next text is not behind a button.
  await page.getByRole('button', { name: 'Add a detail' }).click();
  await page.context().unrouteAll();
  await service(page, () => verdictOf('HIGH-RISK'));
  await check(page, 'An AI that ranks job applicants.');
  await expect(word(page)).toHaveText('High-risk');
  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What the law asks of you' })).toBeVisible();
});
