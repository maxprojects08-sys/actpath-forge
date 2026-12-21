# Devpost sections

**DRAFT, for the maintainers**

## What leaves Atlassian

| Data | Destination and storage |
| --- | --- |
| The text being checked, including linked context when used, plus confirmed role, Annex III points, answers and an optional evaluation date | The classification API runs on Vercel in Frankfurt (`fra1`). It does not store request bodies. [Privacy](../PRIVACY.md) · [Request builder](../../src/actpath.js) · [Hosting configuration](../../../vercel.json) |
| Saved results, labels and review state | Jira issue properties or Confluence page properties. The user chooses when to save. [Privacy](../PRIVACY.md) |
| Recent classifications, decision logs and short-lived exports | Forge app storage. [Security](../SECURITY.md) |
| Atlassian credentials and identity fields | The classifier does not receive Atlassian credentials or separate account ID and site URL fields. Ordinary text may contain identifiers. [Privacy](../PRIVACY.md) |

The external classification API makes ActPath ineligible for Runs on Atlassian. [Security](../SECURITY.md)

## The law and the workflow gate

Admins choose which transitions and risk levels require a review. By default, the gate requires a current
independent review for high-risk and prohibited work items, plus a compliance plan for high-risk items.
[Review gate](../REVIEW_GATE.md) · [Settings panel](../../src/frontend/settings.jsx)

The role you confirm affects which legal duties apply to your situation. Classification follows the rule
engine and the legal knowledge graph built from the official EU AI Act text.
[Forge request builder](../../src/actpath.js) · [Legal graph](../../../data/ai_act.json)

## Impact

Article 99(3) sets a maximum of €35,000,000 or 7% of the previous financial year's worldwide turnover for
undertakings, if higher, for a prohibited practice. Article 99(4) sets €15,000,000 or 3% for covered breaches.
The lower cap applies to SMEs including start-ups. Article 99(6a) extends the lower cap for the duties tier to
small mid-cap enterprises. [Penalty wording](../../src/legal/penalties.js)

Article 50 starts on 2 August 2026. The Digital Omnibus moves Annex III duties to 2 December 2027 and Annex I
product duties to 2 August 2028. [Legal graph](../../../data/ai_act.json)

The structured check matched the Commission's risk level in 388/388 examples when given the facts stated in the
guidance. The out-of-scope Annex III profiles had no trigger by construction. The free-text check matched
224/388 levels in the sealed run and 223/388 on the 15 December rerun. ActPath asked a deciding question first
in 186/388 cases in the sealed run. [Commission report](../../../evaluations/commission_blind_all.md)

The measured snapshot at `b8caf2b` had 3,909 passing tests. [Observed test counts](../../../evaluations/TEST_COUNT.md)

## What ActPath does in a compliance workflow

- Checks Article 5 prohibitions, Article 6 and 6(3) high-risk rules, Annex III use cases and Article 50 transparency. [Graph and API proof](../../../tests/test_forge_legal_audit.py)
- Asks a question when a decisive fact is missing. [Question flow](../../test/issue-panel.test.js)
- Reads linked work through Teamwork Graph, so the parent epic's hiring context can change the story's verdict. [Graph context](../../test/twg-graph-context-ui.test.js)
- Creates Jira sub-tasks with the duties' legal start dates. [Compliance plan](../../test/plan.test.js)
- Drafts Annex IV technical documentation as a Confluence child page. [Dossier](../../test/dossier.test.js)
