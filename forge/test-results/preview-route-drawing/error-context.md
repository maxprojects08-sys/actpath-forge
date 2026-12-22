# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: preview.spec.js >> route-drawing
- Location: test-ui/preview.spec.js:11:3

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  -  1
+ Received  + 38

- Array []
+ Array [
+   Object {
+     "id": "color-contrast",
+     "impact": "serious",
+     "targets": Array [
+       Array [
+         "h4",
+       ],
+       Array [
+         "div[data-testid=\"actpath-route-card\"] > div > div:nth-child(1) > p",
+       ],
+       Array [
+         "div:nth-child(2) > div:nth-child(1) > div > div > div > p",
+       ],
+       Array [
+         "div[data-testid=\"actpath-route-card\"] > div > div:nth-child(2) > div:nth-child(1) > div > div > p",
+       ],
+       Array [
+         "div:nth-child(1) > div > div > p > strong",
+       ],
+       Array [
+         "div:nth-child(2) > div > p:nth-child(1)",
+       ],
+       Array [
+         "a",
+       ],
+       Array [
+         "div:nth-child(2) > div:nth-child(2) > div > p:nth-child(2)",
+       ],
+       Array [
+         "div:nth-child(2) > div > p:nth-child(2) > strong:nth-child(1)",
+       ],
+       Array [
+         "strong:nth-child(2)",
+       ],
+     ],
+   },
+ ]
```

# Page snapshot

```yaml
- main [ref=e2]:
  - generic [ref=e3]:
    - heading "EU AI Act check" [level=1] [ref=e4]
    - generic [ref=e5]:
      - generic [ref=e6]:
        - heading "Route through the AI Act" [level=3] [ref=e7]
        - paragraph [ref=e8]: The words of this work item, taken through the AI Act one question at a time.
      - generic [ref=e9]:
        - generic [ref=e10]:
          - paragraph [ref=e15]: “job applicants”
          - generic [ref=e16]:
            - button [ref=e17] [cursor=pointer]:
              - generic [ref=e19]:
                - paragraph [ref=e20]: AI
                - paragraph [ref=e21]: system?
              - paragraph [ref=e29]: Art. 3(1)
            - button [ref=e30] [cursor=pointer]:
              - generic [ref=e32]:
                - paragraph [ref=e33]: In
                - paragraph [ref=e34]: scope?
              - paragraph [ref=e42]: Art. 2
            - button [ref=e43] [cursor=pointer]:
              - paragraph [ref=e46]: Banned?
              - paragraph [ref=e54]: Art. 5
            - button [ref=e55] [cursor=pointer]:
              - generic [ref=e57]:
                - paragraph [ref=e58]: Product
                - paragraph [ref=e59]: safety?
              - paragraph [ref=e67]: Art. 6(1)
            - button [ref=e68] [cursor=pointer]:
              - paragraph [ref=e71]: High-risk?
              - paragraph [ref=e78]: Annex III
            - button [ref=e79] [cursor=pointer]:
              - paragraph [ref=e82]: Exempt?
              - paragraph [ref=e89]: Art. 6(3)
            - button [ref=e90] [cursor=pointer]:
              - generic [ref=e92]:
                - paragraph [ref=e93]: Tell
                - paragraph [ref=e94]: people?
              - paragraph [ref=e101]: Art. 50
            - button [ref=e102] [cursor=pointer]:
              - paragraph [ref=e107]: Verdict
        - generic [ref=e112]:
          - generic [ref=e113]:
            - heading "Is the use on the AI Act’s high-risk list, such as hiring, education or credit?" [level=4] [ref=e114]
            - paragraph [ref=e115]: The words match a use on the high-risk list. That decides the verdict.
          - generic [ref=e116]:
            - generic [ref=e119]:
              - paragraph [ref=e121]: This work item says
              - paragraph [ref=e122]:
                - text: “and ranks
                - strong [ref=e123]: job applicants
                - text: so recruiters”
            - generic [ref=e125]:
              - paragraph [ref=e126]:
                - text: "The law says:"
                - link "Annex III, point 4(a)" [active] [ref=e127] [cursor=pointer]:
                  - /url: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02024R1689-20260727#anx_III
              - paragraph [ref=e128]:
                - text: “AI systems intended to be used for the
                - strong [ref=e129]: recruitment or selection of natural persons
                - text: ", in particular to place targeted job advertisements, to analyse and filter job applications, and to"
                - strong [ref=e130]: evaluate candidates
                - text: ”
```

# Test source

```ts
  1  | import { readFileSync } from 'node:fs';
  2  | import { fileURLToPath } from 'node:url';
  3  | import { expect, test } from '@playwright/test';
  4  | import AxeBuilder from '@axe-core/playwright';
  5  | import { interactiveStates } from '../preview/states.js';
  6  | 
  7  | const states = JSON.parse(readFileSync(new URL('../preview/out/states.json', import.meta.url), 'utf8'));
  8  | const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
  9  | 
  10 | for (const name of states) {
  11 |   test(name, async ({ page }, info) => {
  12 |     await page.goto(`/${name}.html`);
  13 |     const setup = interactiveStates[name];
  14 |     if (setup?.action) await page.getByRole('button', { name: setup.action }).click();
  15 |     if (setup) await expect(page.getByText(setup.ready, { exact: true })).toBeVisible();
  16 |     await page.screenshot({ path: fileURLToPath(new URL(`./screens/${name}.png`, import.meta.url)) });
  17 | 
  18 |     const audit = await new AxeBuilder({ page }).withTags(tags).analyze();
  19 |     await info.attach('axe-results', { body: JSON.stringify(audit.violations, null, 2), contentType: 'application/json' });
  20 |     const severe = audit.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical');
> 21 |     expect.soft(severe.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }))).toEqual([]);
     |                                                                                                                      ^ Error: expect(received).toEqual(expected) // deep equality
  22 | 
  23 |     const targets = await page.locator('button:enabled:visible, a[href]:visible').all();
  24 |     const elements = await Promise.all(targets.map((target) => target.elementHandle()));
  25 |     await page.evaluate(() => document.activeElement?.blur());
  26 |     const visited = new Set();
  27 |     // A native date input exposes multiple keyboard stops (day, month, year and
  28 |     // calendar indicator) while counting as one DOM node. Give each date field
  29 |     // room for those stops; the assertion below still requires every target.
  30 |     const dateFields = await page.locator('input[type="date"]:enabled:visible').count();
  31 |     const tabLimit = await page.locator('button, input, select, textarea, a[href], [tabindex], [contenteditable]').count() + 1 + 4 * dateFields;
  32 |     for (let step = 0; step < tabLimit && visited.size < targets.length; step++) {
  33 |       await page.keyboard.press('Tab');
  34 |       for (const [index, element] of elements.entries()) {
  35 |         if (!visited.has(index) && await element.evaluate((node) => node === document.activeElement)) visited.add(index);
  36 |       }
  37 |     }
  38 |     expect([...targets.keys()].filter((index) => !visited.has(index)), 'enabled buttons and links missed by Tab').toEqual([]);
  39 |   });
  40 | }
  41 | 
```