# Accessibility

Checked on 14 Dec 2026 on the production install (Jira issue panel, Confluence byline panel, both AI Act registers)
at 1920x1080, against WCAG 2.2 AA. The UI is built only from Forge UI Kit components, so focus handling,
keyboard operation and colour contrast come from the Atlassian Design System.

| Check | Result |
|---|---|
| Keyboard | Every action is a UI Kit `Button`, `Link` or `SectionMessageAction`: reachable with Tab, used with Enter or Space, visible focus ring. No click handlers on non-interactive elements. |
| Names | Every button has visible text (no icon-only buttons). Links say where they go ("Article 26(1) (EUR-Lex)", "Open in Jira search"). The register search field has a `Label`. |
| State not by colour alone | Risk levels are written in words on every badge ("High-risk", "Possibly prohibited"). The selected register filter is also said in text ("Showing High-risk only"). The expand toggle says "Show…" or "Hide…". |
| Colour and themes | Only design tokens, no hard-coded colours (enforced by `test/frontend-theme.test.js`), so light and dark mode and Atlassian's contrast settings apply. |
| Structure | One `h1` per surface where the host shows no title (Confluence byline popup and register); sections use `h2`/`h3`, duty groups `h4`. Lists are real lists. |
| Loading and errors | Loading states say what is happening in text next to the spinner; errors say what happened and offer a retry button. |
| Language | Interface copy in plain English; dates written out ("2 Dec 2027"). |

Known limit: UI Kit's `Button` takes no `aria-*` props, so the register filter buttons cannot expose `aria-pressed`;
the "Showing … only" text says the same thing to screen readers.
