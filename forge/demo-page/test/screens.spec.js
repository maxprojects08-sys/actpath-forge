// The first view of the backlog X-ray and the quiz, and what starts them. The rest of the two screens is in features.spec.js.
import { expect, test } from '@playwright/test';
import { BACKLOG } from '../backlog.js';
import { answerToBacklog, PHONE, PHONE_WITH_BARS, screen, service } from './helpers.js';

const SIZES = [{ width: 1440, height: 810 }, { width: 1366, height: 650 }, { width: 1920, height: 960 }, { width: 820, height: 1180 }, PHONE, PHONE_WITH_BARS, { width: 360, height: 640 }];
const start = (page) => page.getByRole('button', { name: 'X-ray my backlog' });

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
  await expect(page.getByRole('heading', { level: 1, name: /AI systems nobody has checked/ })).toBeVisible();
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
