// What holds on every screen of the page: anyone can use it, nothing is cut off, and it asks no other address for anything.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { answerTo, answerToBacklog, example, LIVE, PHONE, service, status, word } from './helpers.js';

const answerToAll = (request) => answerTo(request) ?? answerToBacklog(request);
const live = (page) => expect(status(page)).toHaveText(LIVE);
/** Every screen of the page, and how a visitor gets there. */
const SCREENS = {
  'the box': ['', async (page) => { await expect(page.locator('#own-words')).toBeVisible(); }],
  'the box with all examples': ['', async (page) => { await page.getByRole('button', { name: 'More examples' }).click(); await page.getByRole('button', { name: 'Check this ticket' }).click(); await expect(page.locator('.problem')).toBeVisible(); }],
  'a question': ['#loan', (page) => expect(page.getByRole('button', { name: 'We use an AI built by someone else' })).toBeVisible()],
  'possibly prohibited': ['#mood', live],
  'high-risk, with linked work': ['#epic', live],
  'transparency duties': ['#chatbot', live],
  'minimal risk': ['#summary', live],
  'a changed ticket': ['#mood', async (page) => { await live(page); await page.getByRole('button', { name: example('mood').change.ask }).click(); await expect(word(page)).toHaveText('High-risk'); await live(page); }],
  'the X-ray': ['#xray', (page) => expect(page.getByRole('button', { name: 'X-ray my backlog' })).toBeVisible()],
  'the X-ray with its result': ['#xray', async (page) => { await page.getByRole('button', { name: 'X-ray my backlog' }).click(); await expect(page.getByRole('button', { name: 'X-ray again' })).toBeVisible({ timeout: 30_000 }); }],
  'the quiz': ['#quiz', (page) => expect(page.locator('.cases').getByRole('button', { name: /^Banned/ })).toBeVisible()],
  'the quiz after an answer': ['#quiz', async (page) => { await page.locator('.cases').getByRole('button', { name: /^Banned/ }).click(); await expect(page.getByRole('button', { name: 'Next case' })).toBeVisible(); }],
};
const open = async (page, name) => {
  const [address, act] = SCREENS[name];
  // A new page each time, also when only the end of the address is another one.
  await page.goto('about:blank');
  await page.goto(`/${address}`);
  await act(page);
};
const calm = (page) => page.emulateMedia({ reducedMotion: 'reduce' });

for (const [size, viewport] of Object.entries({ 'a laptop': { width: 1440, height: 900 }, 'a phone': PHONE })) {
  test(`no screen has accessibility problems on ${size}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize(viewport);
    await calm(page);
    await service(page, answerToAll);
    for (const name of Object.keys(SCREENS)) {
      await open(page, name);
      for (const summary of await page.locator('summary').all()) await summary.click();
      // The bar stays in place while the visitor scrolls, so it covers a part of some link at any moment.
      await page.addStyleTag({ content: '.top { position: static !important; }' });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect.soft(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target.join(' ')) })), name).toEqual([]);
    }
  });
}

/** The words on screen that begin or end outside of the window, or outside of a box that cuts them off. */
function cutOff() {
  const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const found = over > 0 ? [`the page is ${over} px wider than the window`] : [];
  const walker = document.createTreeWalker(document.querySelector('.page'), NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.data.trim() || !parent.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || parent.closest('.hidden, .skip, [aria-hidden="true"], script, style')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const { left, right, width } = range.getBoundingClientRect();
    if (width < 2 || getComputedStyle(parent).clipPath !== 'none') continue;
    if (left < -1 || right > document.documentElement.clientWidth + 1) found.push(`"${node.data.trim().slice(0, 40)}" goes from ${Math.round(left)} to ${Math.round(right)}`);
  }
  return found;
}
const WINDOWS = [[320, 568], [344, 882], [390, 844], [599, 900], [600, 900], [799, 1000], [800, 1000], [844, 390], [1024, 768], [1440, 900], [1920, 1080]];

test('nothing is wider than the window or cut off, from a narrow phone to a wide screen', async ({ page }) => {
  test.slow();
  await calm(page);
  await service(page, answerToAll);
  for (const name of Object.keys(SCREENS)) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, name);
    for (const summary of await page.locator('summary').all()) await summary.click();
    for (const [width, height] of WINDOWS) {
      await page.setViewportSize({ width, height });
      expect.soft(await page.evaluate(cutOff), `${name} at ${width} by ${height}`).toEqual([]);
    }
  }
});

test('with the browser zoomed to 200 %, every screen still fits and its main button can be reached', async ({ page }) => {
  await calm(page);
  await service(page, answerToAll);
  // A laptop's window of 1280 by 720 at 200 %
  await page.setViewportSize({ width: 640, height: 360 });
  for (const name of ['the box', 'a question', 'possibly prohibited', 'the X-ray', 'the quiz']) {
    await open(page, name);
    expect.soft(await page.evaluate(cutOff), name).toEqual([]);
    const button = page.locator('main button:visible:not(.skip)').last();
    await button.scrollIntoViewIfNeeded();
    await expect(button, name).toBeInViewport();
    // The bar leaves most of the window to the content.
    expect((await page.locator('.top').boundingBox()).height, name).toBeLessThan(360 / 4);
  }
});

test('a visitor with larger letters in the browser can read everything', async ({ page }) => {
  await calm(page);
  await service(page, answerToAll);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ['the box', 'a question', 'possibly prohibited', 'the X-ray with its result', 'the quiz']) {
    await open(page, name);
    await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });
    expect.soft(await page.evaluate(cutOff), name).toEqual([]);
  }
});

test.describe('with a finger', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test('everything of the page that can be pressed is at least 44 px high and wide', async ({ page }) => {
    test.slow();
    await calm(page);
    await service(page, answerToAll);
    const small = () => page.locator('.page').evaluate((node) => [...node.querySelectorAll('a, button, summary, textarea')]
      // The app's own cards keep the sizes that they have in Jira, and a link inside of a sentence is as high as its line.
      .filter((part) => part.checkVisibility() && !part.closest('.panel-body, .feature, .skip, .because, .facts li, .facts p, .linked, .note'))
      // A press anywhere on the row of a found ticket opens it, and so does one on the card of a risk level.
      .map((part) => ({ text: part.textContent.slice(0, 30), box: (part.closest('[data-testid="xray-finding"], .answers li') ?? part).getBoundingClientRect() }))
      .filter(({ box }) => box.width > 1 && (box.height < 43.5 || box.width < 43.5)).map(({ text, box }) => `${text}: ${Math.round(box.width)} by ${Math.round(box.height)}`));
    for (const name of Object.keys(SCREENS)) {
      await open(page, name);
      for (const summary of await page.locator('summary').all()) await summary.click();
      expect.soft(await small(), name).toEqual([]);
    }
    await open(page, 'the box');
    await page.getByRole('button', { name: 'Menu' }).click();
    expect(await small(), 'the open menu').toEqual([]);
  });
});

test('the words on every button and link stay readable while the mouse is on them', async ({ page }) => {
  test.slow();
  await calm(page);
  await service(page, answerToAll);
  /** The contrast between the letters of an element and what is behind them. */
  const contrast = (node) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const over = [];
    for (let part = node; part; part = part.parentElement) over.unshift(getComputedStyle(part).backgroundColor);
    canvas.fillStyle = '#fff'; canvas.fillRect(0, 0, 1, 1);
    const light = (colour) => {
      canvas.fillStyle = colour; canvas.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const behind = over.map(light).at(-1);
    const letters = light(getComputedStyle(node).color);
    return (Math.max(behind, letters) + 0.05) / (Math.min(behind, letters) + 0.05);
  };
  for (const name of ['the box with all examples', 'a question', 'possibly prohibited', 'high-risk, with linked work', 'transparency duties', 'minimal risk', 'the X-ray', 'the quiz']) {
    await open(page, name);
    const all = page.locator(':is(.top, .home, .question, .verdict, .ticket, .facts, .onward, .more h3, .xray, .cases) :is(a, button, summary):visible');
    for (const part of await all.all()) {
      await part.hover();
      expect.soft(await part.evaluate(contrast), `${name}: ${await part.innerText()}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('in high contrast mode the box, the buttons and the deciding words have an edge or a colour of their own', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await service(page, answerToAll);
  const style = (locator) => locator.evaluate((node) => {
    const { color, backgroundColor, borderTopWidth, borderTopStyle, borderTopColor } = getComputedStyle(node);
    return { color, backgroundColor, edge: borderTopStyle === 'none' ? 0 : parseFloat(borderTopWidth), borderTopColor };
  });
  await open(page, 'the box');
  for (const part of [page.locator('.box'), page.getByRole('button', { name: 'Check this ticket' }), page.locator('.install'), page.locator('.examples button').first()]) {
    const { edge, borderTopColor, backgroundColor } = await style(part);
    expect(edge).toBeGreaterThanOrEqual(1);
    expect(borderTopColor).not.toBe(backgroundColor);
  }
  await page.locator('.examples button').first().click();
  const [chosen, other] = [await style(page.locator('.examples button').first()), await style(page.locator('.examples button').nth(1))];
  expect(chosen).not.toEqual(other);
  await open(page, 'possibly prohibited');
  const words = await style(page.locator('.ticket mark b'));
  expect(words.color).not.toBe(words.backgroundColor);
  expect(words.backgroundColor).not.toBe((await style(page.locator('.ticket'))).backgroundColor);
  await open(page, 'a question');
  expect((await style(page.locator('.question .next button').first())).edge).toBeGreaterThanOrEqual(1);
  await open(page, 'the X-ray');
  expect((await style(page.getByRole('button', { name: 'X-ray my backlog' }))).edge).toBeGreaterThan(0.5);
});

test('nothing moves for a visitor who asked for no movement, and very little for anyone else', async ({ page }) => {
  const moving = () => page.evaluate(() => document.getAnimations().map(({ effect }) => effect.getComputedTiming().endTime).filter((time) => time > 0));
  await service(page, answerToAll);
  await calm(page);
  for (const name of ['the box', 'possibly prohibited', 'a question', 'the quiz']) {
    await open(page, name);
    expect(await moving(), name).toEqual([]);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 'possibly prohibited');
  await expect.poll(moving).toEqual([]);
});

test('whatever has the keyboard has a clear edge and is never behind the bar', async ({ page }) => {
  test.slow();
  await calm(page);
  await service(page, answerToAll);
  const held = () => page.evaluate(() => {
    const node = document.activeElement;
    if (!node || node === document.body) return null;
    const drawn = (part) => { const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(part); return (outlineStyle !== 'none' && parseFloat(outlineWidth) >= 1.5) || boxShadow !== 'none'; };
    const bar = document.querySelector('.top');
    const { top, bottom } = node.getBoundingClientRect();
    const middle = (top + bottom) / 2;
    return { name: `${node.tagName} ${node.textContent.slice(0, 30)}`, edge: drawn(node) || Boolean(node.closest('.box') && drawn(node.closest('.box'))), hidden: !bar.contains(node) && !node.matches('.skip') && middle < bar.getBoundingClientRect().bottom };
  });
  for (const [width, height] of [[1280, 640], [390, 664]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['the box', 'a question', 'possibly prohibited', 'the quiz']) {
      await open(page, name);
      await page.locator('.facts summary').last().focus();
      const faults = [];
      for (let i = 0, last = null; i < 40; i += 1) {
        await page.keyboard.press('Shift+Tab');
        const now = await held();
        if (!now || now.name === last) break;
        last = now.name;
        if (!now.edge) faults.push(`${now.name} has no edge`);
        if (now.hidden) faults.push(`${now.name} is behind the bar`);
      }
      expect.soft(faults, `${name} at ${width} by ${height}`).toEqual([]);
    }
  }
});

test('the letters come from the typeface of the page', async ({ page }) => {
  await service(page, answerToAll);
  const fonts = await page.context().newCDPSession(page);
  await fonts.send('DOM.enable');
  await fonts.send('CSS.enable');
  /** How many letters of the screen each typeface has drawn, and whether it came with the page. */
  const drawnIn = async () => {
    const { root } = await fonts.send('DOM.getDocument');
    const { nodeIds } = await fonts.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '.page :is(h1, h2, h3, h4, p, a, button, span, li, summary, textarea)' });
    const counts = { own: 0, other: {} };
    for (const nodeId of nodeIds) {
      for (const { familyName, isCustomFont, glyphCount } of (await fonts.send('CSS.getPlatformFontsForNode', { nodeId })).fonts) {
        if (isCustomFont) counts.own += glyphCount; else counts.other[familyName] = (counts.other[familyName] ?? 0) + glyphCount;
      }
    }
    return counts;
  };
  for (const name of ['the box', 'a question', 'possibly prohibited', 'the X-ray', 'the quiz']) {
    await open(page, name);
    await page.evaluate(() => document.fonts.ready);
    // A live answer that comes in the middle draws a part again, and then the count starts again too.
    await expect(async () => {
      const { own, other } = await drawnIn();
      expect(own, name).toBeGreaterThan(200);
      expect(other, name).toEqual({});
    }).toPass({ timeout: 15_000 });
  }
});

test('no screen asks another address, reports an error or keeps anything', async ({ page, baseURL }) => {
  test.slow();
  const [hosts, errors] = [new Set(), []];
  page.on('request', (request) => { if (!/^(data|blob|about):/.test(request.url())) hosts.add(new URL(request.url()).origin); });
  page.on('pageerror', ({ message }) => errors.push(message));
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  await calm(page);
  await service(page, answerToAll);
  for (const name of Object.keys(SCREENS)) await open(page, name);
  expect([...hosts]).toEqual([baseURL]);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => [document.cookie, localStorage.length, sessionStorage.length])).toEqual(['', 0, 0]);
  expect(await page.context().cookies()).toEqual([]);
});

test('the page wakes the service when it opens and after a long pause, without a word of the visitor', async ({ page }) => {
  await page.clock.install();
  await service(page);
  const asked = [];
  page.on('request', (request) => { const { pathname } = new URL(request.url()); if (pathname.startsWith('/api/')) asked.push([request.method(), pathname, request.postData()]); });
  await page.goto('/');
  await expect.poll(() => asked).toEqual([['GET', '/api/health', null]]);
  const box = page.locator('#own-words');
  await box.fill('An AI that ranks');
  await page.clock.fastForward('03:00');
  await box.fill('An AI that ranks job');
  expect(asked).toHaveLength(1);
  await page.clock.fastForward('02:00');
  await box.fill('An AI that ranks job applicants');
  await expect.poll(() => asked).toEqual([['GET', '/api/health', null], ['GET', '/api/health', null]]);
});

test('every screen says in the tab where the visitor is, and has one main headline', async ({ page }) => {
  await service(page, answerToAll);
  for (const [name, title, headline] of [
    ['the box', 'Is your AI legal in the EU?', 'Is your AI legal in the EU?'],
    ['possibly prohibited', `Possibly prohibited: ${example('mood').summary}`, 'Possibly prohibited'],
    ['the X-ray', 'Backlog X-ray', /backlog/],
    // The case itself, and that is another one in each round.
    ['the quiz', 'Quiz', /^[A-Z].+\.$/],
  ]) {
    await open(page, name);
    await expect(page).toHaveTitle(`${title} | ActPath`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(headline);
    await expect(page.getByRole('main')).toHaveCount(1);
  }
});
