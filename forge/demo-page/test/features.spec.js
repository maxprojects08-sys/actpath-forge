// The two screens that are a feature of the app's register: the X-ray of the example backlog and the quiz.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { CASES } from '../../src/quiz/cases.js';
import { BACKLOG } from '../backlog.js';
import { answerToBacklog, NAMES, parts, PHONE, service as serve, still, word } from './helpers.js';

const service = (page, reply = answerToBacklog) => serve(page, reply);
/** What the X-ray has to find in the example backlog, worst first. */
const found = (label) => BACKLOG.filter((item) => item.expect?.label === label && item.expect.outcome === 'finding');
const KINDS = [['Possibly prohibited', 'PROHIBITED', 'prohibited'], ['High-risk', 'HIGH-RISK', 'high'], ['Transparency duties', 'TRANSPARENCY', 'transparency']];
const ALL_FOUND = KINDS.flatMap(([, label]) => found(label));
const could = BACKLOG.filter((item) => item.expect);
const BANNED = found('PROHIBITED').at(-1);
const HEADLINE = `${ALL_FOUND.length} AI systems nobody has checked. ${found('PROHIBITED').length} should not ship as described.`;

const xray = (page) => page.getByRole('main').locator('.xray');
const start = (page) => xray(page).getByRole('button', { name: 'X-ray my backlog' }).first().click();
const headline = (page) => page.getByRole('heading', { level: 1, name: HEADLINE });
async function runXray(page) { await page.goto('/#xray'); await start(page); await expect(headline(page)).toBeVisible(); }
const quiz = (page) => page.getByRole('region', { name: 'Quiz' });
const scrollY = (page) => page.evaluate(() => window.scrollY);
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const seriousIn = async (page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' ')}`);

test('the X-ray waits for its button, with the backlog in view', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#xray');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What AI is hiding in this backlog?');
  await expect(xray(page).getByRole('button')).toHaveText(['X-ray my backlog', `See all ${BACKLOG.length} tickets`]);
  await expect(xray(page).getByRole('link', { name: BACKLOG[0].summary })).toBeInViewport();
  await xray(page).getByRole('button', { name: `See all ${BACKLOG.length} tickets` }).click();
  await xray(page).getByRole('link', { name: BACKLOG.at(-1).summary }).scrollIntoViewIfNeeded();
  await expect(xray(page).getByRole('link', { name: BACKLOG.at(-1).summary })).toBeInViewport({ ratio: 1 });
  expect(asked).toHaveLength(0);
});

test('the X-ray shows what it found first, the worst on top, and the ordinary tickets on request', async ({ page }) => {
  const asked = await service(page);
  await runXray(page);
  const groups = page.locator('.group');
  await expect(groups).toHaveCount(KINDS.length);
  for (const [i, [name, label, level]] of KINDS.entries()) {
    await expect(groups.nth(i).getByRole('heading', { level: 2 })).toHaveText(`${name} ${found(label).length}`);
    await expect(groups.nth(i)).toHaveAttribute('data-level', level);
    expect((await groups.nth(i).locator('.key').allTextContents()).sort()).toEqual(found(label).map(({ key }) => key).sort());
  }
  const silent = ALL_FOUND.filter((item) => item.expect.saysAi === false).length;
  expect(silent).toBeGreaterThan(0);
  await expect(page.getByText('Never says “AI”', { exact: true })).toHaveCount(silent);
  await expect(page.locator('.outcome')).toContainText(`${silent} of them never say “AI”`);
  await expect(page.locator('.outcome')).toContainText(`Searched ${BACKLOG.length} work items`);
  // Only what could involve AI goes to the service, and there is no register here to add anything to.
  expect(asked).toHaveLength(could.length);
  expect(asked.every(({ description }) => could.some(({ summary }) => description.startsWith(summary)))).toBe(true);
  await expect(page.getByRole('button', { name: /register/ })).toHaveCount(0);

  const ordinary = page.locator('.ordinary');
  await expect(ordinary.getByRole('link')).toHaveCount(0);
  await ordinary.getByText(`See the ${BACKLOG.length - ALL_FOUND.length} ordinary tickets`).click();
  // Every ticket of the backlog is on the page once: found, or ordinary.
  const keys = [...await page.locator('.group .key').allTextContents(), ...await ordinary.locator('a span').allTextContents()];
  expect(keys.sort()).toEqual(BACKLOG.map(({ key }) => key).sort());
});

test('a found ticket opens with a click anywhere on its row, and the link and Back both lead to the X-ray as it was left', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const asked = await service(page);
  await runXray(page);
  const row = page.getByTestId('xray-finding').filter({ hasText: BANNED.key });
  for (const leave of [() => page.goBack(), () => page.getByRole('link', { name: 'Back to the X-ray' }).click()]) {
    await row.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    const left = await scrollY(page);
    expect(left).toBeGreaterThan(0);
    const { x, y } = await row.locator('.law').boundingBox();
    await page.mouse.click(x + 5, y + 5);
    await expect(page).toHaveURL(new RegExp(`#${BANNED.id}$`));
    await expect(word(page)).toHaveText(NAMES['POSSIBLY PROHIBITED']);
    await expect(page.locator('.ticket')).toContainText(BANNED.description);
    await expect.poll(() => scrollY(page)).toBe(0);
    const sent = asked.length;
    await leave();
    await expect(headline(page)).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(left);
    expect(asked).toHaveLength(sent);
  }
  expect(page.context().pages()).toHaveLength(1);
});

test('a find takes a click from its first moment, also while it moves from the list to its place', async ({ page }) => {
  await service(page);
  await page.goto('/#xray');
  await start(page);
  const under = await page.evaluate(() => new Promise((done) => {
    const seen = [];
    (function look() {
      const row = document.querySelector('.group li');
      if (row && document.documentElement.dataset.morph !== 'xray') { done(seen); return; }
      if (row) {
        const { left, top, height } = row.getBoundingClientRect();
        seen.push(document.elementFromPoint(left + 20, top + height / 2)?.closest('a')?.hash);
      }
      requestAnimationFrame(look);
    }());
  }));
  expect(under.length).toBeGreaterThan(3);
  expect([...new Set(under)]).toEqual([await page.locator('.group a').first().getAttribute('href')]);
});

test('a found ticket opens with the answer that the X-ray has, and its row becomes the card of the ticket', async ({ page }) => {
  const asked = await service(page);
  await runXray(page);
  await page.evaluate(() => {
    window.seen = [];
    const start = document.startViewTransition;
    document.startViewTransition = (change) => {
      const cards = () => [...document.querySelectorAll('.box, .ticket, [data-opened]')].filter((card) => getComputedStyle(card).viewTransitionName === 'words').map((card) => (card.matches('[data-opened]') ? 'row' : card.className));
      const last = cards();
      return start.call(document, async () => { await change(); window.seen.push([last, cards(), document.querySelector('h1').textContent.trim()]); });
    };
  });
  const sent = asked.length;
  await page.getByRole('link', { name: BANNED.summary }).click();
  await expect(word(page)).toHaveText(NAMES['POSSIBLY PROHIBITED']);
  await expect(page.locator('.verdict')).toContainText('Answered live in');
  await page.goBack();
  await expect(headline(page)).toBeVisible();
  expect(await page.evaluate(() => window.seen)).toEqual([[['row'], ['ticket'], NAMES['POSSIBLY PROHIBITED']], [['ticket'], ['row'], HEADLINE]]);
  expect(asked).toHaveLength(sent);
});

test('on a phone, a screen that comes in from the side does not make the page wider', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true })).newPage();
  await service(page);
  await page.goto('/#xray');
  await start(page);
  await expect(headline(page)).toBeVisible();
  await page.evaluate(() => {
    window.widest = 0;
    (function look() { window.widest = Math.max(window.widest, window.innerWidth, document.documentElement.scrollWidth); requestAnimationFrame(look); }());
  });
  for (const { summary } of [BANNED, found('HIGH-RISK')[0]]) {
    await page.getByRole('link', { name: summary }).click();
    await page.waitForTimeout(500);
    await page.goBack();
    await expect(headline(page)).toBeVisible();
  }
  expect(await page.evaluate(() => window.widest)).toBe(PHONE.width);
  await page.context().close();
});

test('a found ticket still opens in a new tab for a visitor who asks for one', async ({ page }) => {
  await service(page);
  await runXray(page);
  const opened = page.context().waitForEvent('page');
  await page.getByRole('link', { name: BANNED.summary }).click({ modifiers: ['ControlOrMeta'], position: { x: 5, y: 5 } });
  await expect((await opened).locator('.ticket')).toContainText(BANNED.description);
  await expect(headline(page)).toBeVisible();
});

test('a ticket of the backlog opens before the X-ray, and Back finds the list as it was', async ({ page }) => {
  await service(page);
  await page.goto('/#xray');
  await xray(page).getByRole('button', { name: `See all ${BACKLOG.length} tickets` }).click();
  // The list opens downwards.
  await still(page);
  const last = xray(page).getByRole('link', { name: BACKLOG.at(-1).summary });
  await last.scrollIntoViewIfNeeded();
  const left = await scrollY(page);
  await last.click();
  await expect(page.locator('.ticket')).toContainText(BACKLOG.at(-1).description);
  await page.goBack();
  await expect(last).toBeInViewport();
  await expect.poll(() => scrollY(page)).toBe(left);
});

test('the X-ray says how far it is, and goes on while the visitor looks at a ticket', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await service(page, async (request) => { await held; return answerToBacklog(request); });
  await page.goto('/#xray');
  await start(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Reading ${BACKLOG.length} tickets…`);
  await expect(xray(page).getByRole('status')).toHaveText(`Searched ${BACKLOG.length} work items. Checking ${could.length} that could involve AI: 0 done, 0 found.`);
  await expect(xray(page).getByRole('progressbar')).toHaveAttribute('aria-valuemax', String(could.length));
  await expect(xray(page).getByRole('button')).toHaveCount(0);
  await parts(page).getByRole('link', { name: 'Quiz' }).click();
  await expect(quiz(page).getByText('Case 1 of 5')).toBeVisible();
  release();
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(headline(page)).toBeVisible();
});

test('when the service is down, the X-ray says so and can be started again', async ({ page }) => {
  let down = true;
  await service(page, (request) => (down ? null : answerToBacklog(request)));
  await page.goto('/#xray');
  await start(page);
  await expect(xray(page).getByRole('alert')).toContainText('Try again in a moment.');
  await expect(xray(page)).not.toContainText('Forge');
  down = false;
  await xray(page).getByRole('button', { name: 'Try again' }).click();
  await expect(headline(page)).toBeVisible();
  await expect(xray(page).getByRole('alert')).toHaveCount(0);
});

test('when the visitor is offline, the X-ray says it in words of this page', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/#xray');
  await start(page);
  await expect(xray(page).getByRole('alert')).toContainText('This page could not reach the ActPath service. Try again in a moment.');
  await expect(xray(page)).not.toContainText('Forge');
});

test('when the service stops in the middle, the X-ray says how far it came and can go on', async ({ page }) => {
  let left = 8;
  await service(page, (request) => ((left -= 1) < 0 ? null : answerToBacklog(request)));
  await page.goto('/#xray');
  await start(page);
  await expect(page.locator('.outcome')).toContainText(new RegExp(`The X-ray stopped early: \\d+ of ${could.length} tickets are checked\\.`));
  left = 100;
  await page.getByRole('button', { name: 'Go on' }).click();
  await expect(headline(page)).toBeVisible();
  await expect(page.locator('.outcome')).not.toContainText('stopped');
});

test('the same result opens in the card that Jira shows, and the X-ray can be run again', async ({ page }) => {
  const asked = await service(page);
  await runXray(page);
  const sent = asked.length;
  await expect(page.getByTestId('xray')).toHaveCount(0);
  await page.getByText('See it the way Jira shows it').click();
  await expect(page.getByTestId('xray').getByRole('heading', { name: HEADLINE })).toBeVisible();
  expect(asked).toHaveLength(sent);
  await page.locator('.own-backlog').getByRole('button', { name: 'X-ray again' }).click();
  await expect(headline(page)).toBeInViewport({ ratio: 1 });
});

test('the quiz asks one case per screen, says what the law says, and ends with the score, all without the service', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#quiz');
  for (let at = 1; at <= 5; at += 1) {
    await expect(quiz(page).getByText(`Case ${at} of 5`)).toBeVisible();
    const text = await page.getByRole('heading', { level: 1 }).textContent();
    const { answer, why, law } = CASES.find((one) => one.text === text);
    await expect(quiz(page).locator('.choices button')).toHaveCount(4);
    await expect(quiz(page).getByRole('button', { name: 'Next case' })).toHaveCount(0);
    await quiz(page).getByRole('button', { name: /^Banned/ }).click();
    await expect(quiz(page).getByRole('status')).toContainText(answer === 'banned' ? 'Right. This is banned.' : 'Not this time.');
    await expect(quiz(page).getByRole('status')).toContainText(why);
    await expect(quiz(page).locator('[data-state="right"]')).toHaveAttribute('data-testid', `actpath-quiz-${answer}`);
    await expect(quiz(page).getByRole('link', { name: /on EUR-Lex$/ })).toBeHidden();
    await quiz(page).locator('summary').click();
    await expect(quiz(page).getByRole('link', { name: `${law.provision} on EUR-Lex` })).toHaveAttribute('href', /^https:\/\/eur-lex\.europa\.eu\//);
    await quiz(page).getByRole('button', { name: at < 5 ? 'Next case' : 'See the score' }).click();
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The law wins 3 to 2');
  await expect(quiz(page).locator('ol > li')).toHaveCount(5);
  await expect(quiz(page).getByText('You got it')).toHaveCount(2);
  await expect(quiz(page).getByText('You said Banned')).toHaveCount(3);
  await quiz(page).getByText('Show me what is banned').click();
  await expect(quiz(page).locator('.banned li')).toHaveCount(8);
  await quiz(page).getByRole('button', { name: 'Play again' }).click();
  await expect(quiz(page).getByText('Case 1 of 5')).toBeVisible();
  await expect(quiz(page).locator('[data-state]')).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('a round goes on where it was after a look at another part of the page', async ({ page }) => {
  await service(page);
  await page.goto('/#quiz');
  await quiz(page).getByRole('button', { name: /^Banned/ }).click();
  await quiz(page).getByRole('button', { name: 'Next case' }).click();
  await expect(quiz(page).getByText('Case 2 of 5')).toBeVisible();
  const text = await page.getByRole('heading', { level: 1 }).textContent();
  await quiz(page).getByRole('button', { name: /^High-risk/ }).click();
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What AI is hiding in this backlog?');
  await page.goBack();
  await expect(quiz(page).getByText('Case 2 of 5')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(text);
  await expect(quiz(page).getByRole('button', { name: 'Next case' })).toBeVisible();
});

test('the first answer to a case counts, and another click changes nothing', async ({ page }) => {
  await page.goto('/#quiz');
  await quiz(page).getByRole('button', { name: /^High-risk/ }).click();
  await quiz(page).getByRole('button', { name: /^High-risk/ }).click();
  await quiz(page).getByRole('button', { name: /^Banned/ }).click({ force: true });
  await expect(quiz(page).getByRole('status')).toContainText('Not this time. This is banned.');
  await expect(quiz(page).locator('[data-state="wrong"]')).toHaveCount(1);
  await expect(quiz(page).getByText('Case 1 of 5')).toBeVisible();
});

/** How many parts of the quiz are moving, or still will. */
const movements = (page) => page.evaluate(() => document.getAnimations().filter(({ playState, effect }) => playState === 'running' && effect.target.parentElement?.closest('.cases')).length);
/** Answers all five cases with "Banned". What is left is the button "See the score". */
async function answerAll(page) {
  for (let at = 1; at <= 5; at += 1) {
    await expect(quiz(page).getByText(`Case ${at} of 5`)).toBeVisible();
    await quiz(page).getByRole('button', { name: /^Banned/ }).click();
    if (at < 5) await quiz(page).getByRole('button', { name: 'Next case' }).click();
  }
}

test('nothing in the quiz waits for a movement to end, and two fast clicks on "Next case" are one step', async ({ page }) => {
  await page.goto('/#quiz');
  const moving = await quiz(page).evaluate(async (part) => {
    const frame = () => new Promise(requestAnimationFrame);
    const press = (name) => [...part.querySelectorAll('button')].find(({ textContent }) => textContent.startsWith(name)).click();
    press('Banned');
    await frame();
    const count = document.getAnimations().length;
    press('Next case');
    press('Next case');
    while (!part.textContent.includes('Case 2 of 5')) await frame();
    press('High-risk');
    return count;
  });
  expect(moving).toBeGreaterThan(0);
  await expect(quiz(page).getByRole('status')).toContainText(/^(Right|Not this time)\./);
  await expect(quiz(page).getByText('Case 2 of 5')).toBeVisible();
  await expect(quiz(page).getByRole('button', { name: 'Next case' })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('html')).not.toHaveAttribute('data-morph');
});

test('the score is there in words from its first moment, while its numbers count, and they count only once', async ({ page }) => {
  await page.goto('/#quiz');
  await answerAll(page);
  const first = await quiz(page).evaluate(async (part) => {
    part.querySelector('.next .button').click();
    while (!part.querySelector('.score')) await new Promise(requestAnimationFrame);
    return { text: part.querySelector('h1').textContent, counting: document.getAnimations().filter(({ effect }) => effect.pseudoElement === '::before' && effect.target.className === 'count').length };
  });
  expect(first).toEqual({ text: 'The law wins 3 to 2', counting: 2 });
  const score = page.getByRole('heading', { level: 1, name: 'The law wins 3 to 2', exact: true });
  await expect(score).toBeVisible();
  await expect.poll(() => movements(page), { intervals: [100] }).toBe(0);
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(score).toBeHidden();
  await page.goBack();
  await expect(score).toBeVisible();
  // The screen comes in as every other one, but nothing in it counts or falls again.
  expect(await page.evaluate(() => document.getAnimations().filter(({ effect }) => effect.target.closest('.score')).length)).toBe(0);
});

test('for a visitor who wants no movement, everything in the quiz is there at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#quiz');
  await page.evaluate(() => {
    window.moved = [];
    const { animate } = Element.prototype;
    Element.prototype.animate = function (...how) { window.moved.push(this.outerHTML); return animate.apply(this, how); };
    const start = document.startViewTransition;
    document.startViewTransition = (change) => { window.moved.push('a view transition'); return start.call(document, change); };
  });
  await answerAll(page);
  await quiz(page).getByRole('button', { name: 'See the score' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'The law wins 3 to 2', exact: true })).toBeVisible();
  expect(await movements(page)).toBe(0);
  await quiz(page).getByText('Show me what is banned').click();
  await quiz(page).getByRole('button', { name: 'Play again' }).click();
  await expect(quiz(page).getByText('Case 1 of 5')).toBeVisible();
  expect(await page.evaluate(() => window.moved)).toEqual([]);
});

test('the keyboard goes on from each new screen, and every screen begins at its top', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await service(page);
  await page.goto('/#xray');
  await xray(page).getByRole('button', { name: 'X-ray my backlog' }).press('Enter');
  await expect(headline(page)).toBeFocused();
  await page.goto('/#quiz');
  for (let at = 1; at <= 5; at += 1) {
    const answer = quiz(page).getByRole('button', { name: /^Tell people/ });
    await answer.press('Enter');
    await expect(answer).toBeFocused();
    const next = quiz(page).getByRole('button', { name: at < 5 ? 'Next case' : 'See the score' });
    await expect(next).toBeInViewport({ ratio: 1 });
    await next.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect.poll(() => scrollY(page)).toBe(0);
  }
});

for (const [name, viewport] of [['a computer', { width: 1366, height: 768 }], ['a phone', PHONE], ['a very small phone', { width: 320, height: 568 }]]) {
  test(`both screens fit on ${name} and have no accessibility problem`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await service(page);
    const check = async () => { expect(await noSideways(page)).toBe(true); expect(await seriousIn(page)).toEqual([]); };
    await page.goto('/#xray');
    await check();
    await start(page);
    await expect(headline(page)).toBeVisible();
    await page.locator('.ordinary summary').click();
    await check();
    await page.goto('/#quiz');
    await check();
    for (let at = 1; at <= 5; at += 1) {
      await quiz(page).getByRole('button', { name: /^High-risk/ }).click();
      // On the smallest screen a long explanation can take the whole of it, but the button still shows.
      await expect(quiz(page).locator('.next .button')).toBeInViewport({ ratio: viewport.width < 360 ? 0.5 : 1 });
      if (at === 1) await check();
      await quiz(page).locator('.next .button').click();
    }
    await quiz(page).locator('summary').click();
    await check();
  });
}
