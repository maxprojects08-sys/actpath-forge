# Atlassian Marketplace listing (draft)

Draft text and settings for the ActPath listing. Placeholders in `{{...}}` are filled in before submitting.
Limits come from Atlassian's [Marketplace app listing principles](https://developer.atlassian.com/platform/marketplace/marketplace-app-listing-principles/)
(checked 14 Dec 2026): app name max 60 characters, no "Atlassian", "plugin", "beta", "add-on" or "app", and not starting
with a product name; tagline max 130; summary max 250; three highlights, each a title of max 50, a summary of max 220
and a 580x330 crop; screenshots 1840x900 that show the app inside the Atlassian UI, each with a caption of max 220.

## Basics

| Field | Value |
| --- | --- |
| App name | ActPath: EU AI Act screening (28 characters; no product name first, no banned words) |
| Partner name | `{{PARTNER_NAME}}` |
| Hosting | Cloud (Forge) |
| Products | Jira, Confluence |
| Categories | Security & compliance; Project management |
| Keywords | EU AI Act, AI governance, compliance, risk assessment, AI register, Rovo, high-risk AI |
| Pricing | Free during launch |
| Logo | `logo-144.png` (from `forge/static/icons/actpath.svg`) |
| Banner | `banner-1120x548.png` |
| Screenshots | `screenshot-1..6-1840x900.png`, in this order: issue panel with a high-risk result; question card; Teamwork Graph box with a published finding; Confluence page check; AI Act register; Rovo agent answer |

## Tagline (max 130 characters)

Check if your AI systems are high-risk under the EU AI Act, inside Jira.

(72 characters)

## Summary (max 250 characters)

See the EU AI Act risk class, duties, dates and exact articles for every AI system your teams build or buy.

(107 characters)

## Highlights (three, each a title of max 50 characters, a summary of max 220 and a 580x330 image)

Images: `highlight-1-580x330.png` (verdict), `highlight-2-580x330.png` (question card), `highlight-3-580x330.png`
(Teamwork Graph box), cropped from the English production captures. Summary lengths: 214, 191 and 216 characters.

1. **Risk class and duties on the work item**
   Open a Jira work item or Confluence page about an AI system and see whether it is prohibited, high-risk,
   transparency-only or minimal, with the duties for your role, the date each applies and a link to the article.

2. **Asks instead of guessing**
   When a decisive fact is missing, such as whether you build the AI or use someone else's, ActPath asks one
   plain question. Save the answer and the result to the work item, searchable with JQL.

3. **Uses the work around it**
   With Teamwork Graph, ActPath reads the parent epic, linked work and recent comments, so a story that never says
   "hiring" is still recognised as part of a hiring system. The Rovo agent and MCP tools work the same way.

## Screenshot captions and alt text (captions max 220 characters)

| Screenshot | Caption | Alt text |
| --- | --- | --- |
| 1 | The EU AI Act check panel on a Jira work item: risk level, the duties for your role grouped by start date, and the exact article on EUR-Lex. | Jira work item with the EU AI Act check panel showing High-risk, Article 6(2) and Annex III, and the next duty date. |
| 2 | When a deciding fact is missing, ActPath asks one plain question instead of guessing. | The panel asking whether the team builds the AI or uses one built by someone else, with three answer buttons. |
| 3 | The panel reads the epic, comments and linked pages through Teamwork Graph, and can publish the finding back to it. | Teamwork Graph box listing the sources used and a green "Published to Teamwork Graph" message. |
| 4 | The same check on a Confluence design page, from the page byline. | Confluence page with the EU AI Act check byline popup showing a saved High-risk result. |
| 5 | The AI Act register: every AI system your teams checked in Jira and Confluence, most serious first. | AI Act register page in Jira with a High-risk count, risk filters, and lists of checked work items and Confluence pages. |
| 6 | The ActPath Rovo agent answers on the work item, using its Teamwork Graph context, with the verdict and the duties for your role. | The ActPath EU AI Act agent's answer in the work item's Agent sessions: HIGH-RISK under Annex III point 4(a), then the provider's duties. |

## More details (long description)

The EU AI Act applies in stages from 2025 to 2027, and teams need to know which of their AI systems it covers
before the dates arrive. ActPath brings that check to where the systems are described: Jira work items and
Confluence pages.

- **Panel and byline:** a verdict with the reason, the duties for providers or deployers, their application dates
  and EUR-Lex links to Regulation (EU) 2024/1689.
- **Saved and searchable:** save a result as a label, a comment and an issue property, then search
  `aiActRisk = "HIGH-RISK"` or `aiActNextDeadline <= "2027-12-31"`, or open the AI Act register page.
- **Rovo agent and MCP:** ask "Is this high-risk under the EU AI Act?" on a work item, or "What changes if we build
  it ourselves?", from Rovo Chat or any MCP client through Atlassian's Rovo MCP server.
- **Teamwork Graph:** classify a work item with its linked work, comments, goals and pages, and publish the finding
  so it can be found in Atlassian search (project admins only).

Every verdict is traced through a legal graph built from the official text, and each legal claim shows whether it
was verified against its source. ActPath gives legal information, not legal advice.

## Privacy and security

- Privacy policy URL: https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/docs/PRIVACY.md
- Security page URL: https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/docs/SECURITY.md
- Data processing: the text being classified is sent to the ActPath backend (EU region, `fra1`) for the request
  only. The backend stores nothing. Inside Atlassian, the app keeps saved results in the customer's Jira, Confluence
  and Teamwork Graph. Forge storage holds a 6-hour cache of recent answers and the connector ids. The cache key is a
  hash, and the cached answer never includes the text or its title.
- Data residency: not applicable to the external call; app data lives in the customer's products and Forge storage.
- Answers for the Marketplace Privacy & Security tab, the scope justifications, the egress statement and the Forge
  security questionnaire: [PRIVACY-SECURITY-TAB.md](PRIVACY-SECURITY-TAB.md).

## Support

| Field | Value |
| --- | --- |
| Support URL | https://github.com/maxprojects08-sys/actpath-forge/issues |
| Support email | peulapeulapeula@gmail.com |
| Documentation URL | https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/README.md |
| End user terms | https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/docs/TERMS.md (or Atlassian's standard terms if the form offers them) |
| Support hours | Weekdays, 09:00 to 17:00 CET; answer within two working days |

## Which app is listed

Once an app is listed, Atlassian no longer lets it be distributed through the developer console's installation link.
The judged app (`fd6b7919-…`, the `app.id` in `manifest.yml`) keeps its installation link for the Codegeist
judging period, so the listing uses a **twin**: a second Forge app in the same Developer Space, deployed from the
same code with only the app id changed (`scripts/deploy-listing-twin.sh`). Enable Sharing for the twin in the
developer console (same privacy and support URLs), then pick it as the app when creating the listing.

## Before submitting

- [ ] Replace every `{{...}}` placeholder (only the partner name is left: the Developer Space name).
- [ ] Register and deploy the listing twin (`scripts/deploy-listing-twin.sh`) and enable Sharing for it.
- [ ] Publish the Developer Space (accept the Marketplace Partner Agreement) and complete partner verification.
- [x] Deploy to the production environment (`forge deploy -e production`) and generate the distribution link
      (done 14 Dec: Sharing with anyone, Jira and Confluence; the same URLs are set in the developer console).
- [ ] Make the repository public, so the privacy, security, support and documentation links resolve.
- [x] Logo, banner and six framed screenshots rendered from real demo-site captures (project files, codegeist/marketplace/).
- [x] Captures retaken on the production install with the account language set to English (14 Dec).
- [x] Name, tagline, summary, highlights and captions checked against the listing principles (14 Dec).
- [ ] Screenshots are 800x600 captures framed at 1840x900, so the app UI is slightly soft. If the listing is
      pursued, retake at a larger browser window for sharper frames.
- [ ] Fill in the Privacy and security tab in full; the principles call an incomplete tab a risk signal.
- [x] Production backend serves `/api/forge/classify` from `fra1` (checked 14 Dec with
      `node forge/scripts/healthcheck.mjs`).
