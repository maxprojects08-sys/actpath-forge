import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { interactiveStates } from '../preview/states.js';

const states = JSON.parse(readFileSync(new URL('../preview/out/states.json', import.meta.url), 'utf8'));
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

for (const name of states) {
  test(name, async ({ page }, info) => {
    // The route map and the X-ray fade in. What is checked is the screen that stays, not a moment on the way there.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${name}.html`);
    const setup = interactiveStates[name];
    if (setup?.action) await page.getByRole('button', { name: setup.action }).click();
    if (setup) await expect(page.getByText(setup.ready, { exact: true })).toBeVisible();
    await page.screenshot({ path: fileURLToPath(new URL(`./screens/${name}.png`, import.meta.url)) });

    const audit = await new AxeBuilder({ page }).withTags(tags).analyze();
    await info.attach('axe-results', { body: JSON.stringify(audit.violations, null, 2), contentType: 'application/json' });
    const severe = audit.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical');
    expect.soft(severe.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }))).toEqual([]);

    const targets = await page.locator('button:enabled:visible, a[href]:visible').all();
    const elements = await Promise.all(targets.map((target) => target.elementHandle()));
    await page.evaluate(() => document.activeElement?.blur());
    const visited = new Set();
    // A native date input exposes multiple keyboard stops (day, month, year and
    // calendar indicator) while counting as one DOM node. Give each date field
    // room for those stops; the assertion below still requires every target.
    const dateFields = await page.locator('input[type="date"]:enabled:visible').count();
    const tabLimit = await page.locator('button, input, select, textarea, a[href], [tabindex], [contenteditable]').count() + 1 + 4 * dateFields;
    for (let step = 0; step < tabLimit && visited.size < targets.length; step++) {
      await page.keyboard.press('Tab');
      for (const [index, element] of elements.entries()) {
        if (!visited.has(index) && await element.evaluate((node) => node === document.activeElement)) visited.add(index);
      }
    }
    expect([...targets.keys()].filter((index) => !visited.has(index)), 'enabled buttons and links missed by Tab').toEqual([]);
  });
}
