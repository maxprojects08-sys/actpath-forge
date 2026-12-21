# AI Act application dates

The issue panel shows the engine's evaluation date. This is separate from the day a person saved the result; the
register shows both when they differ. The panel's date comparison evaluates a different day without writing to Jira.

The dates below are the schedule recorded in [the legal graph](../../data/ai_act.json). The primary sources
are the [consolidated AI Act](https://eur-lex.europa.eu/eli/reg/2024/1689/2026-07-27/eng), the
[Digital Omnibus](https://eur-lex.europa.eu/eli/reg/2026/1744/oj), and the original
[AI Act](https://eur-lex.europa.eu/eli/reg/2024/1689/oj/eng). The Commission's
[AI Act Service Desk](https://ai-act-service-desk.ec.europa.eu/en) provides article and annex summaries.
The [Commission's implementation timetable](https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai)
also lists 2 December 2027 for Annex III and 2 August 2028 for Annex I products.

| Graph node | Effective date | Source | Where the app uses it |
| --- | --- | --- | --- |
| `date_article4` | 2025-02-02 | Original Article 113(a) and Article 4 | Original AI literacy date in duties, timeline and plans |
| `date_article5_general` | 2025-02-02 | Original Article 113(a) and Article 5(1)(a)–(h) | Original prohibited practices |
| `date_gpai_application` | 2025-08-02 | Article 113(b), Chapter V | GPAI model duties |
| `date_article4_amended` | 2026-07-27 | Regulation (EU) 2026/1744, Article 1(5) and Article 4 | Amended AI literacy wording |
| `date_article50` | 2026-08-02 | Article 113 and Article 50 | Transparency duties and due dates |
| `date_annex_iii_original` | 2026-08-02 | Original Article 113, third paragraph | Original Annex III schedule when checking historical versions |
| `date_article5_new` | 2026-12-02 | Amended Article 113(a), Article 5(1)(ba) and (bb) | Start of the added prohibitions |
| `date_art50_transition` | 2026-12-02 | Amended Article 111(4) | Transitional Article 50 marking duty for systems already on the market |
| `date_annex_i_original` | 2027-08-02 | Original Article 113(c) | Historical Annex I schedule |
| `date_gpai_transition` | 2027-08-02 | Article 111(3) | Duties for GPAI models placed on the market before 2 August 2025 |
| `date_annex_iii` | 2027-12-02 | Amended Article 113(c)(i) | Annex III duties in the panel, timeline, register and Jira plan |
| `date_annex_i` | 2028-08-02 | Amended Article 113(c)(ii) | Annex I product high-risk duties and due dates |

The register's law timeline says in plain words what starts to apply on each of these dates
([`lawDates.js`](../src/frontend/components/lawDates.js)); a test compares its dates with the legal graph.

The Act entered into force on 1 August 2024 under Article 113. Each result includes the date returned by the
engine for that duty. The register summarizes those dates and the plan copies them to Jira due dates. The
prohibition banner directs users to the applicable article instead of presenting a single date for every practice.
