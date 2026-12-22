// The first screen and what frames every screen: the box, its button, the examples, the bar at the top and the foot.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { INSTALL } from '../links.js';
import { IDEAS, OWN, TICKETS } from '../tickets.js';
import { answerTo, answers, box, check, example, hold, NAMES, parts, PHONE_WITH_BARS, screen, service, still, word } from './helpers.js';

const FIRST = { mood: 'Stress detection', assign: 'Staff monitoring', loan: 'Loan decisions', chatbot: 'Travel chatbot' };
const button = (page) => page.getByRole('button', { name: 'Check this ticket' });
const open = async (page, address = '/') => { const asked = await service(page); await page.goto(address); return asked; };
// The browser scrolls by whole pixels, so an edge that ends on half a pixel can stay that much out of sight.
const inView = (target) => expect(target).toBeInViewport({ ratio: 0.98 });
const question = answers.find(({ response }) => response.status === 'needs_input').response;
const chosen = (page) => page.locator('.examples [aria-pressed="true"]');
const phone = { viewport: PHONE_WITH_BARS, hasTouch: true, isMobile: true };

test('the whole first screen is in the first view of a small laptop, with the examples in one row', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await open(page);
  await inView(page.getByRole('heading', { level: 1, name: 'Is your AI legal in the EU?' }));
  await inView(box(page));
  await inView(button(page));
  const row = [...Object.values(FIRST), 'More examples'].map((name) => page.getByRole('button', { name }));
  for (const item of row) await inView(item);
  // The row comes in from a little below.
  await still(page);
  const tops = await Promise.all(row.map(async (item) => Math.round((await item.boundingBox()).y)));
  expect(new Set(tops).size).toBe(1);
  // Another browser may draw the letters wider: the row still holds.
  await page.addStyleTag({ content: '.first button { letter-spacing: .04em; }' });
  await expect.poll(async () => Math.round((await row.at(-1).boundingBox()).y)).toBe(tops[0]);
});

test('a typed ticket is sent as it is, to this address only, and opens its answer', async ({ page, baseURL }) => {
  const others = [];
  page.on('request', (request) => { if (!request.url().startsWith(baseURL)) others.push(request.url()); });
  const text = 'Rank people who apply for a job with us.';
  const asked = await service(page, () => question);
  await page.goto('/');
  await check(page, text);
  await expect(screen(page)).toHaveAttribute('data-screen', 'question');
  await expect(page).toHaveURL(/#answer$/);
  expect(asked[0]).toEqual({ description: `${OWN.summary}\n\n${text}`, all_duties: true });
  expect(others).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0, 0, '']);
});

for (const key of ['Control+Enter', 'Meta+Enter']) {
  test(`${key} checks the ticket, and Enter alone starts a new line`, async ({ page }) => {
    const asked = await service(page, () => question);
    await page.goto('/');
    await box(page).click();
    await page.keyboard.type('An AI that sorts');
    await page.keyboard.press('Enter');
    await page.keyboard.type('job applications');
    await expect(screen(page)).toHaveAttribute('data-screen', 'home');
    expect(asked).toEqual([]);
    await page.keyboard.press(key);
    await expect(screen(page)).toHaveAttribute('data-screen', 'question');
    expect(asked[0].description).toBe(`${OWN.summary}\n\nAn AI that sorts\njob applications`);
  });
}

test('an empty box is not sent, says what is missing, and gets the keyboard', async ({ page }) => {
  const asked = await open(page);
  await expect(box(page)).toHaveAccessibleName('What should the AI do?');
  await expect(box(page)).toHaveAccessibleDescription('No account needed. Your text is not stored.');
  await box(page).fill('   ');
  await button(page).click();
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(box(page)).toHaveAccessibleDescription('Describe what the AI should do. One sentence is enough.');
  await box(page).fill('A');
  await expect(box(page)).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('.problem')).toHaveCount(0);
  expect(asked).toEqual([]);
});

for (const [id, name] of Object.entries(FIRST)) {
  test(`the example “${name}” only fills the box, and the button checks it`, async ({ page }) => {
    const asked = await open(page);
    await page.getByRole('button', { name }).click();
    await expect(box(page)).toHaveValue(example(id).description);
    await expect(chosen(page)).toHaveText([name]);
    await expect(screen(page)).toHaveAttribute('data-screen', 'home');
    await expect(button(page)).toBeFocused();
    await expect(button(page)).toHaveAccessibleDescription('Change it if you like, then check it.');
    expect(asked).toEqual([]);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await (NAMES[example(id).expect.label] ? expect(word(page)).toHaveText(NAMES[example(id).expect.label]) : expect(screen(page)).toHaveAttribute('data-screen', 'question'));
  });
}

test('another example takes the place of the first, and a change to its text makes it the visitor’s own', async ({ page }) => {
  const asked = await service(page, (request) => answerTo(request) ?? question);
  await page.goto('/');
  await page.getByRole('button', { name: FIRST.mood }).click();
  await page.getByRole('button', { name: FIRST.chatbot }).click();
  await expect(box(page)).toHaveValue(example('chatbot').description);
  await expect(chosen(page)).toHaveText([FIRST.chatbot]);
  await box(page).press('End');
  await box(page).pressSequentially(' It also books hotels.');
  await expect(chosen(page)).toHaveCount(0);
  await expect(box(page)).toHaveAccessibleDescription('No account needed. Your text is not stored.');
  await button(page).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'question');
  await expect(page).toHaveURL(/#answer$/);
  expect(asked[0].description).toBe(`${OWN.summary}\n\n${example('chatbot').description} It also books hotels.`);
});

test('more examples come as a list when asked for, and the list closes again', async ({ page }) => {
  await open(page);
  const list = page.locator('#others');
  await expect(list).toBeHidden();
  await page.getByRole('button', { name: 'More examples' }).click();
  await expect(page.getByRole('button', { name: 'Fewer examples' })).toHaveAttribute('aria-expanded', 'true');
  await expect(list.getByRole('listitem')).toHaveCount(TICKETS.length - Object.keys(FIRST).length + IDEAS.length);
  for (const { name, description } of IDEAS) {
    await list.getByRole('button', { name }).click();
    await expect(box(page)).toHaveValue(description);
    await expect(chosen(page)).toHaveText([name]);
  }
  await page.getByRole('button', { name: 'Fewer examples' }).click();
  await expect(list).toBeHidden();
});

test('the example that needs its epic opens as a ticket', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'More examples' }).click();
  await page.getByRole('link', { name: 'Looks harmless until ActPath reads its epic' }).click();
  await expect(page).toHaveURL(/#epic$/);
  await expect(page.locator('.ticket')).toContainText(example('epic').linked.summary);
  await expect(word(page)).toHaveText(NAMES[example('epic').expect.label]);
});

test('while the service is slow, the button says so and the ticket is sent once', async ({ page }) => {
  const { release, reply } = hold();
  const asked = await service(page, async (request) => { await reply(request); return question; });
  await page.goto('/');
  await check(page, 'An AI that sorts job applications.');
  const waiting = page.getByRole('button', { name: 'Checking…' });
  await expect(waiting).toBeVisible();
  await expect(box(page)).toHaveValue('An AI that sorts job applications.');
  await waiting.click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'home');
  expect(asked).toHaveLength(1);
  release();
  await expect(screen(page)).toHaveAttribute('data-screen', 'question');
});

for (const [size, use] of Object.entries({ 'a laptop': { viewport: { width: 1366, height: 650 } }, 'a phone': phone })) {
  test(`a long ticket scrolls inside the box on ${size}, and its button stays in sight`, async ({ browser }) => {
    const page = await browser.newPage(use);
    await open(page);
    await box(page).fill('We buy an AI that reads every CV and gives each person a score.\n'.repeat(40));
    expect(await box(page).evaluate((node) => node.scrollHeight - node.clientHeight)).toBeGreaterThan(200);
    await button(page).scrollIntoViewIfNeeded();
    await inView(button(page));
    await expect(box(page)).toBeInViewport({ ratio: 0.5 });
    await page.close();
  });
}

test('what a visitor typed is still in the box after a look at another part, and a new ticket starts empty', async ({ page }) => {
  await service(page, () => question);
  await page.goto('/');
  await box(page).fill('Half of a');
  await parts(page).getByRole('link', { name: 'Quiz' }).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'quiz');
  await parts(page).getByRole('link', { name: 'Check a ticket' }).click();
  await expect(box(page)).toHaveValue('Half of a');
  await parts(page).getByRole('link', { name: 'Backlog X-ray' }).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'xray');
  await page.goBack();
  await expect(box(page)).toHaveValue('Half of a');
  await expect(box(page)).toBeFocused();
  await check(page, 'An AI that ranks people who apply for a loan.');
  await expect(screen(page)).toHaveAttribute('data-screen', 'question');
  await page.getByRole('link', { name: 'Check another ticket' }).first().click();
  await expect(box(page)).toHaveValue('');
});

/** Keeps app.js back until `arrive` is called, as on a slow connection. */
async function lateScript(page) {
  let arrive;
  const late = new Promise((resolve) => { arrive = resolve; });
  await page.route('**/demo/app.js*', async (route) => { await late; await route.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  return arrive;
}
test('what a visitor writes before the script has arrived stays, and so does the place in the text', async ({ page }) => {
  await service(page);
  const arrive = await lateScript(page);
  const text = example('summary').description.slice(0, 20);
  await box(page).pressSequentially(text);
  arrive();
  await expect.poll(() => box(page).evaluate((node) => Object.keys(node).some((key) => key.startsWith('__react')))).toBe(true);
  await expect(box(page)).toBeFocused();
  await page.keyboard.type('X');
  await expect(box(page)).toHaveValue(`${text}X`);
});

test('a press of the button before the script has arrived is answered as soon as it is there', async ({ page }) => {
  await service(page);
  const arrive = await lateScript(page);
  await box(page).fill(example('summary').description);
  await button(page).click({ noWaitAfter: true });
  arrive();
  await expect(word(page)).toHaveText('Minimal risk');
});

test('the bar marks where the visitor is, and leads to every part', async ({ page }) => {
  await open(page);
  const here = parts(page).locator('[aria-current="page"]');
  for (const [address, name] of [['/#own', 'Check a ticket'], ['/#mood', 'Check a ticket'], ['/#xray', 'Backlog X-ray'], ['/#HR-83', 'Backlog X-ray'], ['/#quiz', 'Quiz']]) {
    await page.goto(address);
    await expect(here).toHaveText([name]);
  }
  await expect(page.getByRole('banner').getByRole('link', { name: 'Install' })).toHaveAttribute('href', INSTALL);
  await page.getByRole('link', { name: /^ActPath/ }).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'home');
});

test('About goes to the foot of the page, with the keyboard, and the address stays', async ({ page }) => {
  await open(page, '/#mood');
  await parts(page).getByRole('link', { name: 'About' }).click();
  await inView(page.getByRole('heading', { name: 'About ActPath' }));
  await expect(page.getByRole('heading', { name: 'About ActPath' })).toBeFocused();
  await expect(page).toHaveURL(/#mood$/);
});

test('the four answers have the names that the app gives them', async ({ page }) => {
  await open(page);
  const list = page.getByRole('region', { name: 'The four risk levels' });
  await expect(list.getByRole('heading', { level: 3 })).toHaveText(Object.values(NAMES));
  await expect(list.getByRole('listitem').first()).toContainText('It may be banned in the EU. Stop until a lawyer has checked it.');
});

test('a press anywhere on one of the four cards opens an example that gets its answer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [i, address] of ['mood', 'epic', 'chatbot', 'summary'].entries()) {
    await open(page);
    await page.getByRole('region', { name: 'The four risk levels' }).getByRole('listitem').nth(i).click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL(new RegExp(`#${address}$`));
    await expect(page.getByTestId('actpath-verdict')).toContainText(Object.values(NAMES)[i]);
  }
});

for (const javaScriptEnabled of [true, false]) {
  test(`the foot says what this page is, and the rest behind three buttons, ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, async ({ browser }) => {
    const page = await browser.newPage({ javaScriptEnabled });
    await open(page);
    const foot = page.getByRole('contentinfo');
    await expect(foot.getByText('This website is a free preview: it shows the app’s own Jira panel and saves nothing.')).toBeVisible();
    await expect(foot.getByRole('link')).toHaveText(['Install the app', 'Check a ticket', 'Backlog X-ray', 'Quiz', 'Install', 'Source code', 'Test results', 'Privacy', 'Contact']);
    for (const name of ['Install the app', 'Install']) await expect(foot.getByRole('link', { name, exact: true })).toHaveAttribute('href', INSTALL);
    await expect(foot.getByText('Legal information, not legal advice.')).toBeVisible();
    for (const [name, text, links] of [
      ['What the installed app adds', 'saves the verdict on the ticket, with a log of every decision', []],
      ['What happens to what you type', 'Your text is sent to our service in Frankfurt to be checked. It isn’t stored or logged, and no AI model reads it.', ['Privacy']],
      ['The code, the tests and the signs', 'Directive 92/58/EEC', ['Read the source', 'the test results']],
    ]) {
      await expect(foot.getByText(text)).toBeHidden();
      await foot.getByText(name).click();
      await expect(foot.getByText(text)).toBeVisible();
      for (const link of links) await expect(foot.locator('details').getByRole('link', { name: link })).toHaveAttribute('href', /^https:\/\//);
    }
    await page.close();
  });
}

test.describe('on a phone', () => {
  test.use(phone);

  test('the title, the box, its button and the first examples are in the first view', async ({ page }) => {
    await open(page);
    await inView(page.getByRole('heading', { level: 1 }));
    await inView(box(page));
    await inView(button(page));
    await inView(page.getByRole('button', { name: FIRST.mood }));
  });

  test('an example from the end of the list brings the box and its button back into view', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'More examples' }).tap();
    await page.getByRole('button', { name: 'Tries to talk ActPath into “minimal risk”' }).tap();
    await expect(box(page)).toHaveValue(example('trick').description);
    await inView(box(page));
    await inView(button(page));
  });

  test('no keyboard comes up before the visitor taps the box', async ({ page }) => {
    await open(page, '/#mood');
    await page.getByRole('link', { name: 'Check another ticket' }).first().tap();
    await expect(box(page)).toBeVisible();
    await expect(box(page)).not.toBeFocused();
    await page.getByRole('button', { name: FIRST.loan }).tap();
    await expect(box(page)).toHaveValue(example('loan').description);
    await expect(box(page)).not.toBeFocused();
  });

  test('the parts are behind a menu, which closes with Escape, with a tap beside it, and after a choice', async ({ page }) => {
    await open(page);
    const menu = page.getByRole('button', { name: 'Menu' });
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(parts(page)).toBeHidden();
    await menu.tap();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(parts(page).getByRole('link')).toHaveText(['Check a ticket', 'Backlog X-ray', 'Quiz', 'About']);
    await page.keyboard.press('Escape');
    await expect(parts(page)).toBeHidden();
    await expect(menu).toBeFocused();
    await menu.tap();
    // The tap lands where an example is, which must not be chosen by it.
    const { x, y } = await page.getByRole('button', { name: FIRST.loan }).boundingBox();
    await page.touchscreen.tap(x + 30, y + 15);
    await expect(parts(page)).toBeHidden();
    await expect(box(page)).toHaveValue('');
    await menu.tap();
    await menu.tap();
    await expect(parts(page)).toBeHidden();
    await menu.tap();
    await parts(page).getByRole('link', { name: 'About' }).tap();
    await expect(parts(page)).toBeHidden();
    await inView(page.getByRole('heading', { name: 'About ActPath' }));
    await menu.tap();
    await parts(page).getByRole('link', { name: 'Quiz' }).tap();
    await expect(screen(page)).toHaveAttribute('data-screen', 'quiz');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  test('the menu turns around where it is, and nothing of the closed one can be reached', async ({ page }) => {
    await open(page);
    const [menu, sheet] = [page.getByRole('button', { name: 'Menu' }), page.locator('#parts')];
    const seen = () => sheet.evaluate((node) => Number(getComputedStyle(node).opacity));
    // Halfway open: the clock of every movement stops there, so a slow machine sees the same.
    await menu.evaluate((node) => node.click());
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.evaluate(() => document.getAnimations().forEach((one) => { one.pause(); one.currentTime = 110; }));
    const halfway = await seen();
    expect(halfway).toBeGreaterThan(0.2);
    expect(halfway).toBeLessThan(1);
    const after = await menu.evaluate(async (node) => {
      node.click();
      await new Promise(requestAnimationFrame);
      return Number(getComputedStyle(document.querySelector('#parts')).opacity);
    });
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThanOrEqual(halfway);
    await expect(sheet).toBeHidden();
    await expect.poll(seen).toBe(0);
    await menu.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('banner').getByRole('link', { name: 'Install', exact: true })).toBeFocused();
  });
});

for (const [width, height] of [[320, 568], [360, 640], [390, 664], [768, 1024], [1024, 768], [1440, 810]]) {
  test(`no accessibility problems and nothing wider than the window at ${width} by ${height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await open(page);
    await page.getByRole('button', { name: 'More examples' }).click();
    await page.getByRole('button', { name: FIRST.assign }).click();
    for (const name of ['What the installed app adds', 'What happens to what you type', 'The code, the tests and the signs']) await page.getByText(name).click();
    if (width < 800) await page.getByRole('button', { name: 'Menu' }).click();
    await expect(parts(page)).toBeVisible();
    // The bar stays in place while the visitor scrolls, so it covers a part of some link at any moment.
    const still = await page.addStyleTag({ content: '.top { position: relative !important; }' });
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
    await still.evaluate((node) => node.remove());
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    // Everything that a finger has to hit reaches 21 pixels above and below its middle.
    if (width < 800) {
      const small = await page.locator('.top a:visible, .top button:visible').evaluateAll((targets) => targets.filter((target) => {
        const { left, right, top, bottom } = target.getBoundingClientRect();
        return [-21, 21].some((away) => !target.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2 + away)));
      }).map(({ textContent }) => textContent));
      expect(small).toEqual([]);
    }
  });
}
