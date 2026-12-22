# Accessibility

Checked on 14 Dec 2026 on the production install (Jira issue panel, Confluence byline panel, both AI Act registers)
at 1920x1080, against WCAG 2.2 AA. The UI is built only from Forge UI Kit components, so focus handling,
keyboard operation and colour contrast come from the Atlassian Design System. The register got a new layout on
21 Dec 2026: that layout was checked with axe and the keyboard in the previews (see below), not yet on the production
install.

| Check | Result |
|---|---|
| Keyboard | Every action is a UI Kit `Button`, `Pressable`, `Link` or `SectionMessageAction`: reachable with Tab, used with Enter or Space, visible focus ring. No click handlers on non-interactive elements. |
| Names | Every button has visible text (no icon-only buttons). Links say where they go ("Article 26(1) (EUR-Lex)", "Open in Jira search"). The register search field has a `Label`. |
| State not by colour alone | Risk levels are written in words on every badge ("High-risk", "Possibly prohibited"). The register's filter is also said in text ("Showing 3 of 8 systems: High-risk."), and every number in its charts is written out. The expand toggle says "Show…" or "Hide…". |
| Colour and themes | Only design tokens, no hard-coded colours (enforced by `test/frontend-theme.test.js`), so light and dark mode and Atlassian's contrast settings apply. |
| Structure | One `h1` per surface where the host shows no title (Confluence byline popup and register); sections use `h2`/`h3`, duty groups `h4`. Lists are real lists. |
| Loading and errors | Loading states say what is happening in text next to the spinner; errors say what happened and offer a retry button. |
| Language | Interface copy in plain English; dates written out ("2 Dec 2027"). |

Known limit: UI Kit's `Button` and `Pressable` take no `aria-*` props, so the register's figures, risk levels and
timeline dates cannot expose `aria-pressed`. The chosen one carries a check mark that is read out ("Chosen", "Shown in
the list below"), and the "Showing …" text says the filter to everyone.

## Automated preview checks

Run `npm run preview && npm run test:ui` from `forge/` after installing Playwright's Chromium browser. The runner reads the
state list that the preview writes: 173 states of the panels, the register, the settings and the features on 22 December
2026. Each state gets one axe audit against the WCAG 2.2 AA tags and one Tab traversal of all enabled buttons and visible
links. A serious or critical finding, or a control that Tab does not reach, fails the test. The `forge-ui` job runs this on
every pull request and uploads the screenshots as `forge-ui-screens`.

These results cover the preview's HTML adapter, sample data and keyboard focus order. The production Atlassian host and
UI Kit need their own manual checks.
