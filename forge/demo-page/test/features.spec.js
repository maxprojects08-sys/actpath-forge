// The backlog X-ray and the quiz, in a browser, with the saved answers in place of the service.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { BACKLOG } from '../backlog.js';
import { answerTo, answerToBacklog, NAMES, parts, PHONE, PHONE_WITH_BARS, screen, service, word } from './helpers.js';

const SIZES = [{ width: 1440, height: 810 }, { width: 1366, height: 650 }, { width: 1920, height: 960 }, { width: 820, height: 1180 }, PHONE, PHONE_WITH_BARS, { width: 360, height: 640 }];
const start = (page) => page.getByRole('button', { name: 'X-ray my backlog' });
const again = (page) => page.getByRole('button', { name: 'X-ray again' });
const card = (page) => page.getByTestId('xray');
const finding = (page, { key }) => card(page).getByRole('link', { name: new RegExp(`^${key} `) });
async function runXray(page) {
  await start(page).click();
  await expect(again(page)).toBeVisible();
}
/** What the X-ray has to find in the example backlog. */
const expected = (needed) => BACKLOG.filter((item) => item.expect && needed(item.expect)).length;
const RESULT = `${expected(({ outcome }) => outcome === 'finding')} AI systems nobody has checked. ${expected(({ label }) => label === 'PROHIBITED')} should not ship as described.`;
const FOUND = expected(({ outcome }) => ['finding', 'question'].includes(outcome));
const BANNED = BACKLOG.find((item) => item.expect?.label === 'PROHIBITED');
const scrollY = (page) => page.evaluate(() => window.scrollY);
/** Keeps every answer of the service back until `release` is called. */
function held(needed = () => true) {
  let release;
  const wait = new Promise((resolve) => { release = resolve; });
  return { release, reply: async (request) => { const known = answerTo(request); if (known && !needed(request)) return known; await wait; return known ?? answerToBacklog(request); } };
}

test('the X-ray starts with its button and nothing else', async ({ page }) => {
  const asked = await service(page, answerToBacklog);
  await page.goto('/#xray');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What AI is hiding in this backlog?');
  await expect(screen(page)).toHaveAttribute('data-screen', 'xray');
  await start(page).hover();
  await page.mouse.wheel(0, 600);
  await page.getByText(`See all ${BACKLOG.length} tickets`).click();
  await expect(page.getByRole('link', { name: new RegExp(`^${BACKLOG[0].key} `) })).toBeVisible();
  await expect(card(page).getByRole('button')).toHaveText(['X-ray my backlog']);
  expect(asked).toHaveLength(0);
});

test('the result comes first, then the counts, then what was found', async ({ page }) => {
  await service(page, answerToBacklog);
  await page.goto('/#xray');
  await runXray(page);
  await expect(card(page).getByRole('heading', { name: RESULT })).toBeVisible();
  await expect(card(page).getByText(/^Searched/)).toHaveText(new RegExp(`^Searched ${BACKLOG.length} work items in \\d+ seconds? and ran the AI Act on the ${expected(() => true)} that could involve AI\\.$`));
  await expect(card(page).getByText(/never say “AI”/)).toContainText(String(expected(({ saysAi }) => saysAi === false)));
  const tiles = card(page).getByTestId(/^xray-tile-/);
  await expect(tiles).toHaveText([['Possibly prohibited', 'PROHIBITED'], ['High-risk', 'HIGH-RISK'], ['Transparency duties', 'TRANSPARENCY']]
    .map(([name, label]) => new RegExp(`^${expected((item) => item.label === label)}${name}`)).concat(/^\d+General duties only/));
  // One above the other: the result, the counts, the first finding, which is one that should not ship.
  const findings = card(page).getByTestId('xray-finding');
  const tops = await Promise.all([card(page).getByRole('heading', { name: RESULT }), tiles.first(), findings.first()].map(async (part) => (await part.boundingBox()).y));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  await expect(findings.first()).toContainText('Possibly prohibited');
  // The counts are equally large and stay inside the card.
  const [edge, boxes] = [await card(page).boundingBox(), await Promise.all((await tiles.all()).map((tile) => tile.boundingBox()))];
  for (const box of boxes) expect(box.x + box.width).toBeLessThan(edge.x + edge.width);
  expect(new Set(boxes.map(({ height }) => Math.round(height))).size).toBe(1);
});

test('all that was found opens with a button, and so do the ordinary tickets', async ({ page }) => {
  await service(page, answerToBacklog);
  await page.goto('/#xray');
  await runXray(page);
  await expect(page.getByTestId('xray-others')).toHaveCount(0);
  await card(page).getByRole('button', { name: `Show all ${FOUND}` }).click();
  await expect(card(page).getByTestId('xray-finding')).toHaveCount(FOUND);
  await card(page).getByRole('button', { name: /^See \d+ work items with only general duties$/ }).click();
  await expect(page.getByTestId('xray-others')).toBeVisible();
  // There is no register behind this page, so nothing offers to add to it.
  await expect(page.getByRole('button', { name: /register/ })).toHaveCount(0);
});

test('after the X-ray, the list of all tickets shows a sign beside each one with an AI system', async ({ page }) => {
  await service(page, answerToBacklog);
  await page.goto('/#xray');
  await page.getByText(`See all ${BACKLOG.length} tickets`).click();
  await expect(page.locator('.tickets li')).toHaveCount(BACKLOG.length);
  await expect(page.locator('.tickets .sign')).toHaveCount(0);
  await runXray(page);
  await expect(page.locator('.tickets .sign')).toHaveCount(FOUND);
  await expect(page.locator('.tickets').getByRole('link', { name: `${BANNED.key} ` })).toHaveAccessibleName(`${BANNED.key} ${BANNED.summary} Possibly prohibited`);
});

test('only tickets that could involve AI are sent to the service', async ({ page }) => {
  const asked = await service(page, answerToBacklog);
  await page.goto('/#xray');
  await runXray(page);
  expect(asked).toHaveLength(expected(() => true));
  expect(asked.every(({ description }) => BACKLOG.some(({ summary, expect: known }) => known && description.startsWith(summary)))).toBe(true);
});

test('a found ticket opens its own answer, and the link and Back both lead to the X-ray as it was left', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 }); // too low for the whole result
  const asked = await service(page, answerToBacklog);
  await page.goto('/#xray');
  await runXray(page);
  for (const leave of [() => page.goBack(), () => page.getByRole('link', { name: 'Back to the X-ray' }).click()]) {
    await finding(page, BANNED).scrollIntoViewIfNeeded();
    const left = await scrollY(page);
    expect(left).toBeGreaterThan(0);
    await finding(page, BANNED).click();
    await expect(page).toHaveURL(new RegExp(`#${BANNED.id}$`));
    await expect(word(page)).toHaveText(NAMES['POSSIBLY PROHIBITED']);
    await expect(page.locator('.ticket')).toContainText(BANNED.description);
    await expect.poll(() => scrollY(page)).toBe(0);
    const sent = asked.length;
    await leave();
    await expect(card(page).getByRole('heading', { name: RESULT })).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(left);
    expect(asked).toHaveLength(sent);
  }
  expect(page.context().pages()).toHaveLength(1);
});

test('a found ticket still opens in a new tab for a visitor who asks for one', async ({ page }) => {
  await service(page, answerToBacklog);
  await page.goto('/#xray');
  await runXray(page);
  const opened = page.context().waitForEvent('page');
  await finding(page, BANNED).click({ modifiers: ['ControlOrMeta'] });
  await expect((await opened).locator('.ticket')).toContainText(BANNED.description);
  await expect(card(page).getByRole('heading', { name: RESULT })).toBeVisible();
});

test('while it runs, the X-ray says how far it is, and it goes on while the visitor looks at a ticket', async ({ page }) => {
  const { reply, release } = held();
  await service(page, reply);
  await page.goto('/#xray');
  await start(page).click();
  await expect(card(page)).toContainText(`Searched ${BACKLOG.length} work items. Checking ${expected(() => true)} that could involve AI: 0 done, 0 found.`);
  await expect(card(page).getByRole('progressbar', { name: 'Work items checked' })).toBeVisible();
  await expect(page.getByTestId('xray-film').locator('> div > div')).toHaveCount(expected(() => true));
  await parts(page).getByRole('link', { name: 'Check a ticket' }).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'home');
  release();
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(again(page)).toBeVisible();
  await expect(card(page).getByRole('heading', { name: RESULT })).toBeVisible();
});

test('the X-ray can be stopped, and started again', async ({ page }) => {
  let left = 4; // the app sends four at a time
  const { reply, release } = held();
  await service(page, (request) => ((left -= 1) < 0 ? reply(request) : answerToBacklog(request)));
  await page.goto('/#xray');
  await start(page).click();
  await expect(card(page)).toContainText('4 done');
  await card(page).getByRole('button', { name: 'Stop' }).click();
  release();
  await expect(again(page)).toBeVisible();
  await expect(card(page)).toContainText(/not checked yet\./);
  left = 1000;
  await again(page).click();
  await expect(card(page).getByRole('heading', { name: RESULT })).toBeVisible();
});

test('when the service is down, the X-ray says what to do, and the next try works', async ({ page }) => {
  let down = true;
  await service(page, (request) => (down ? null : answerToBacklog(request)));
  await page.goto('/#xray');
  await start(page).click();
  await expect(card(page)).toContainText(/Try again/);
  await expect(card(page).getByTestId('xray-finding')).toHaveCount(0);
  down = false;
  await card(page).getByRole('button', { name: 'Try again' }).click();
  await expect(card(page).getByRole('heading', { name: RESULT })).toBeVisible();
});

test('when the visitor is offline, the X-ray says it in words of this page', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/#xray');
  await start(page).click();
  await expect(card(page).getByText('This page could not reach the ActPath service. Try again in a moment.')).toBeVisible();
  await expect(card(page)).not.toContainText('Forge');
});

test('when the service stops in the middle, the X-ray keeps what it has and can go on', async ({ page }) => {
  let left = 8;
  await service(page, (request) => ((left -= 1) < 0 ? null : answerToBacklog(request)));
  await page.goto('/#xray');
  await runXray(page);
  await expect(card(page)).toContainText('The X-ray stopped before the end');
  left = 1000;
  await card(page).getByRole('button', { name: 'Go on' }).click();
  await expect(card(page).getByRole('heading', { name: RESULT })).toBeVisible();
  await expect(card(page)).not.toContainText('stopped');
});

test('a ticket of the closed list opens its own answer, and Back opens the X-ray at the same place', async ({ page }) => {
  await service(page, answerToBacklog);
  await page.goto('/#xray');
  await page.getByText(`See all ${BACKLOG.length} tickets`).click();
  const last = page.getByRole('link', { name: new RegExp(`^${BACKLOG.at(-1).key} `) });
  await last.scrollIntoViewIfNeeded();
  const left = await scrollY(page);
  await last.click();
  await expect(page.locator('.ticket')).toContainText(BACKLOG.at(-1).description);
  await page.goBack();
  await expect(last).toBeInViewport();
  await expect.poll(() => scrollY(page)).toBe(left);
});

test('the quiz opens on its first case and plays a whole round without asking the service', async ({ page }) => {
  const asked = await service(page);
  await page.goto('/#quiz');
  const quiz = page.locator('.cases');
  await expect(quiz.getByRole('heading', { level: 1 })).toHaveText('Can you spot a banned AI?');
  for (let at = 1; at <= 5; at += 1) {
    await expect(quiz.getByText(`Case ${at} of 5`)).toBeVisible();
    await quiz.getByRole('button', { name: /^Banned/ }).click();
    await expect(quiz.getByRole('link', { name: /on EUR-Lex$/ })).toBeVisible();
    await quiz.getByRole('button', { name: at < 5 ? 'Next case' : 'See the score' }).click();
  }
  await expect(quiz.getByRole('heading', { name: 'The law wins 3 to 2' })).toBeVisible();
  await expect(quiz.getByText(/totals of your site/)).toHaveCount(0);
  await quiz.getByRole('button', { name: 'Play again' }).click();
  await expect(quiz.getByText('Case 1 of 5')).toBeVisible();
  expect(asked).toEqual([]);
});

test('the quiz says at once whether an answer is right, and the next case is one click away', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto('/#quiz');
  const quiz = page.locator('.cases');
  await quiz.getByTestId('actpath-quiz-high-risk').click();
  await expect(quiz.getByRole('status')).toContainText('Not this time. This is banned.');
  await expect(quiz.getByTestId('actpath-quiz-banned')).toContainText('Right answer');
  await expect(quiz.getByTestId('actpath-quiz-high-risk')).toContainText('Your answer');
  await expect(quiz.getByText('The law 1')).toBeVisible();
  const next = quiz.getByRole('button', { name: 'Next case' });
  await expect(next).toBeInViewport({ ratio: 1 });
  await next.click();
  await quiz.getByTestId('actpath-quiz-high-risk').click();
  await expect(quiz.getByRole('status')).toContainText('Right.');
  await expect(quiz.getByText('You 1')).toBeVisible();
});

test('the quiz shows only its case: what is banned is closed, and nothing closes the case', async ({ page }) => {
  await page.goto('/#quiz');
  const banned = page.getByRole('list').filter({ hasText: 'Social scoring' });
  await expect(page.getByText('Case 1 of 5')).toBeVisible();
  await expect(page.locator('.cases').getByRole('button', { name: 'Close' })).toHaveCount(0);
  await expect(banned).toHaveCount(0);
  const place = await page.locator('.cases .feature').boundingBox();
  await page.getByText('Show me what is banned').click();
  await expect(page.getByText('Article 5 of the AI Act bans these uses, some of them with narrow exceptions.')).toBeVisible();
  await expect(banned.getByRole('listitem')).toHaveCount(8);
  expect(await page.locator('.cases .feature').boundingBox()).toEqual(place);
  await page.getByText('Show me what is banned').click();
  await expect(banned).toHaveCount(0);
});

test('a round goes on where it was after a look at another part of the page', async ({ page }) => {
  await service(page);
  await page.goto('/#quiz');
  await page.getByTestId('actpath-quiz-banned').click();
  await page.getByRole('button', { name: 'Next case' }).click();
  await expect(page.getByText('Case 2 of 5')).toBeVisible();
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(start(page)).toBeVisible();
  await page.goBack();
  await expect(page.getByText('Case 2 of 5')).toBeVisible();
});

test('in a low window, the verdict and the next case come into view by themselves', async ({ page }) => {
  for (const viewport of [PHONE_WITH_BARS, { width: 1366, height: 650 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.goto('/#quiz');
    await page.getByTestId('actpath-quiz-high-risk').click();
    await expect(page.getByText('Not this time. This is banned.')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Next case' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Next case' }).click();
    const question = page.locator('.cases').getByRole('heading', { level: 3 }).first();
    await expect(question).toBeFocused();
    const bar = await page.locator('.top').boundingBox();
    await expect.poll(async () => (await question.boundingBox()).y).toBeGreaterThanOrEqual(bar.height);
    await expect(page.getByTestId('actpath-quiz-no-special-rules')).toBeInViewport({ ratio: 1 });
  }
});

for (const viewport of SIZES) {
  test(`the first view has the whole start on ${viewport.width} by ${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/#xray');
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(start(page)).toBeInViewport({ ratio: 1 });
    await page.goto('/#quiz');
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.cases').getByRole('heading', { level: 3 }).first()).toBeInViewport({ ratio: 1 });
    for (const answer of ['banned', 'high-risk', 'tell-people', 'no-special-rules']) await expect(page.getByTestId(`actpath-quiz-${answer}`)).toBeInViewport({ ratio: 1 });
  });
}

for (const [size, viewport] of [['a laptop', { width: 1280, height: 720 }], ['a phone', PHONE], ['a small phone', { width: 360, height: 640 }]]) {
  test(`no accessibility problems and no sideways scrolling on ${size}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await service(page, answerToBacklog);
    const look = async (what) => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map(({ id, nodes }) => ({ what, id, targets: nodes.map(({ target }) => target.join(' ')) }))).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    };
    await page.goto('/#xray');
    await look('the X-ray before its start');
    await runXray(page);
    await look('the X-ray at its end');
    await page.goto('/#quiz');
    await look('a case');
    await page.getByTestId('actpath-quiz-high-risk').click();
    await expect(page.getByRole('button', { name: 'Next case' })).toBeVisible();
    await look('a case with its answer');
    await page.getByText('Show me what is banned').click();
    await look('what is banned');
  });
}
