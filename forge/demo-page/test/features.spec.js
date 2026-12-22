// The way in and out of the backlog X-ray and the quiz, and their first view. What the two screens say is in screens.spec.js.
import { expect, test } from '@playwright/test';
import { BACKLOG } from '../backlog.js';
import { answerToBacklog, NAMES, parts, PHONE, PHONE_WITH_BARS, screen, service, word } from './helpers.js';

const SIZES = [{ width: 1440, height: 810 }, { width: 1366, height: 650 }, { width: 1920, height: 960 }, { width: 820, height: 1180 }, PHONE, PHONE_WITH_BARS, { width: 360, height: 640 }];
const start = (page) => page.getByRole('button', { name: 'X-ray my backlog' });
/** The headline of the finished X-ray, with what it has to find in the example backlog. */
const expected = (needed) => BACKLOG.filter((item) => item.expect && needed(item.expect)).length;
const RESULT = `${expected(({ outcome }) => outcome === 'finding')} AI systems nobody has checked. ${expected(({ label }) => label === 'PROHIBITED')} should not ship as described.`;
const result = (page) => page.getByRole('heading', { level: 1, name: RESULT });
async function runXray(page) {
  await start(page).click();
  await expect(result(page)).toBeVisible();
}
const BANNED = BACKLOG.find((item) => item.expect?.label === 'PROHIBITED');
/** One of the last in the list of what was found, which has the worst on top. */
const LOW = BACKLOG.find((item) => item.expect?.label === 'TRANSPARENCY' && item.expect.outcome === 'finding');
const finding = (page, { summary }) => page.getByTestId('xray-finding').getByRole('link', { name: summary });
const scrollY = (page) => page.evaluate(() => window.scrollY);

test('only its button starts the X-ray: a hover, a scroll or a look at the list does not', async ({ page }) => {
  const asked = await service(page, answerToBacklog);
  await page.goto('/#xray');
  await expect(screen(page)).toHaveAttribute('data-screen', 'xray');
  await start(page).hover();
  await page.mouse.wheel(0, 600);
  await page.getByRole('button', { name: `See all ${BACKLOG.length} tickets` }).click();
  await page.mouse.wheel(0, 1200);
  await expect(start(page)).toBeVisible();
  expect(asked).toHaveLength(0);
});

test('while it reads, each ticket with an AI system gets its sign as soon as the answer is there', async ({ page }) => {
  let [left, release] = [4, null]; // the app sends four at a time
  const held = new Promise((resolve) => { release = resolve; });
  await service(page, async (request) => { if ((left -= 1) < 0) await held; return answerToBacklog(request); });
  await page.goto('/#xray');
  await start(page).click();
  await expect(page.locator('.xray').getByRole('status')).toContainText('4 done');
  const signs = await page.locator('.backlog .sign').count();
  expect(signs).toBeGreaterThan(0);
  expect(signs).toBeLessThanOrEqual(4);
  release();
  await expect(result(page)).toBeVisible();
});

test('a found ticket opens its own answer, and the link and Back both lead to the X-ray as it was left', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 }); // too low for the whole result
  const asked = await service(page, answerToBacklog);
  await page.goto('/#xray');
  await runXray(page);
  for (const leave of [() => page.goBack(), () => page.getByRole('link', { name: 'Back to the X-ray' }).click()]) {
    await finding(page, LOW).scrollIntoViewIfNeeded();
    const left = await scrollY(page);
    expect(left).toBeGreaterThan(0);
    await finding(page, LOW).click();
    await expect(page).toHaveURL(new RegExp(`#${LOW.id}$`));
    await expect(word(page)).toHaveText(NAMES.TRANSPARENCY);
    await expect(page.locator('.ticket')).toContainText(LOW.description);
    await expect.poll(() => scrollY(page)).toBe(0);
    const sent = asked.length;
    await leave();
    await expect(result(page)).toBeVisible();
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
  await expect(result(page)).toBeVisible();
});

test('when the visitor is offline, the X-ray says it in words of this page', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/#xray');
  await start(page).click();
  await expect(page.getByRole('alert')).toContainText('This page could not reach the ActPath service. Try again in a moment.');
  await expect(page.getByRole('main')).not.toContainText('Forge');
});

test('a ticket of the whole list opens its own answer, and Back opens the list at the same place', async ({ page }) => {
  await service(page, answerToBacklog);
  await page.goto('/#xray');
  await page.getByRole('button', { name: `See all ${BACKLOG.length} tickets` }).click();
  const last = page.locator('.backlog').getByRole('link', { name: BACKLOG.at(-1).summary });
  await last.scrollIntoViewIfNeeded();
  const left = await scrollY(page);
  await last.click();
  await expect(page.locator('.ticket')).toContainText(BACKLOG.at(-1).description);
  await page.goBack();
  await expect(last).toBeInViewport();
  await expect.poll(() => scrollY(page)).toBe(left);
});

test('the quiz says at once which answer is right, and nothing gives an answer away before', async ({ page }) => {
  await page.goto('/#quiz');
  await expect(page.getByText('Case 1 of 5')).toBeVisible();
  await expect(page.getByText('Social scoring')).toHaveCount(0);
  await expect(page.getByText('Show me what is banned')).toHaveCount(0);
  await expect(page.locator('.cases mark')).toHaveCount(0);
  await page.getByTestId('actpath-quiz-high-risk').click();
  await expect(page.getByTestId('actpath-quiz-banned')).toContainText('Right answer');
  await expect(page.getByTestId('actpath-quiz-high-risk')).toContainText('Your answer');
  await expect(page.locator('.cases mark')).toHaveCount(1);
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
    const question = page.getByRole('heading', { level: 1 });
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
    for (const answer of ['banned', 'high-risk', 'tell-people', 'no-special-rules']) await expect(page.getByTestId(`actpath-quiz-${answer}`)).toBeInViewport({ ratio: 1 });
  });
}
