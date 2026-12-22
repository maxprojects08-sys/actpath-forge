# Claims audit

**Baseline:** `main` at `a0d5320`, 16 December 2026, re-checked on `main` at `f62a132`, 18 December 2026 (README badges and links, new `forge/docs/GETTING_STARTED.md`; action count re-read from `forge/manifest.yml`: 10 actions, 10 agent actions, 10 MCP tools), and on `main` at `65d7235`, 21 December 2026 (README opening and workflow table, FRIA, incident and MCP rows). Scope: the root README, the Forge docs, the Marketplace
copy, and the Codegeist drafts under `forge/docs/drafts/`. This audits repository evidence, not the state
of a live installation. The public listing and its submitted privacy answers have **not** been rewritten.

**Read the status before quoting a number.** Match = supported by this revision. Fixed = the baseline was
wrong or ambiguous; corrected in this documentation change. Historical = a dated run, example or snapshot,
not a new result on main. External = needs a provider, site, owner or other evidence outside this checkout.
Plan = a target, instruction or proposed feature, not a result. Revise = use the correction shown at the
next edit or submission. Examples and related ratios are grouped with their denominators. List numbering,
identifiers within links, command arguments and screenshot filenames are not benchmark counts.

Run `cd forge && node --test test/docs-claims.test.js test/docs-links.test.js` to check the numeric contracts
and local links. The tests compare documentation against the named artifacts. Case counts do **not** prove
that a new run passes. To publish a new total, run `make test-all` and update the dated evidence, not just
the total. A new measurement never replaces the sealed reports.

## Before the next submission

- Keep the 155/155 structured result tied to **Article 5, Annex III or Annex I**. The first two alone cover
  147 cases; eight more are Annex I. The 224/388 sealed free-text result and 223/388 rerun are different runs.
- The listing's final application year should be **2028**, not 2027: the graph includes Annex I products.
- Describe voluntary text and optional credentials accurately. The request has no dedicated identity fields,
  but ordinary text may contain identifiers. A deployment can use a classifier key and a separate signing key.
- Treat Marketplace eligibility, site-specific OAuth, production timings and support commitments as separate
  release checks. No eligibility or approval is established by a build.


## [README.md](../README.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| Jira and Confluence panels screen against Regulation (EU) 2024/1689 using the legal graph. | Match | [manifest.yml](../forge/manifest.yml) · [forge.py](../api/forge.py) · [ai_act.json](../data/ai_act.json) |
| Seven production captures are linked, dated 15 December 2026. Their presence does not prove a current installation. | Historical | [screenshots](../forge/docs/screenshots) |
| The shared install link works on an eligible site; actual installation and access are site-specific. | External | [manifest.yml](../forge/manifest.yml) · [README.md](../forge/README.md) |
| Hiring epic setup in 30 seconds is an estimate, not a timing result. | Plan | [README.md](../README.md) |
| Parent context can supply the hiring purpose; ranking job applicants falls under Annex III 4(a). | Match | [twg-handlers.test.js](../forge/test/twg-handlers.test.js) · [test_forge_api.py](../tests/test_forge_api.py) |
| The Rovo action returns the classifier result rather than computing a new verdict. | Match | [conversation.test.js](../forge/test/rovo/conversation.test.js) |
| One sub-task per planned duty with legal date and link, subject to Jira permissions and date-field availability. | Match | [plan.test.js](../forge/test/plan.test.js) |
| Project administrators can publish a finding after an organisation admin connects the connector. | Match | [twg-findings.test.js](../forge/test/twg-findings.test.js) |
| An unresolved decisive fact triggers a question rather than a guessed verdict. | Match | [issue-panel.test.js](../forge/test/issue-panel.test.js) |
| The panel can save a result to the issue or page. | Match | [handlers.test.js](../forge/test/handlers.test.js) · [confluence-save.test.js](../forge/test/confluence-save.test.js) |
| Annex IV documentation is a draft with explicit gaps. | Match | [dossier.test.js](../forge/test/dossier.test.js) |
| Article 27 FRIA creates a draft for human review when the saved deployer result includes that duty. | Match | [fria.test.js](../forge/test/fria.test.js) |
| The default single reviewer cannot be the reporter or saver; admin policy can change this. | Match | [review.js](../forge/src/review.js) · [gate-policy.test.js](../forge/test/gate-policy.test.js) |
| The validator applies only to configured transitions and can require a plan in addition to a review. | Match | [index.js](../forge/src/index.js) · [gate-plan.test.js](../forge/test/gate-plan.test.js) |
| Article 73 report is linked in Jira; it does not itself notify the authority. | Match | [incident.test.js](../forge/test/incident.test.js) |
| Rechecking substantive edits marks stale results and invalidates previous reviews; editorial changes can be ignored. | Match | [freshness.test.js](../forge/test/freshness.test.js) |
| The register aggregates accessible saved items and their duty dates. | Match | [register.test.js](../forge/test/register.test.js) |
| A CSV row carries the system result, fingerprint, review and decision log. | Match | [evidence.test.js](../forge/test/evidence.test.js) · [decisions.test.js](../forge/test/decisions.test.js) |
| Both offline verifiers check chain order, hashes and row consistency. | Match | [verify-html.test.js](../forge/test/verify-html.test.js) · [verify-evidence.test.js](../forge/test/verify-evidence.test.js) |
| A change to a checked field can fail chain validation. Only a trusted signature covers every byte, not every unsigned CSV character. | Revise | [verify-evidence.test.js](../forge/test/verify-evidence.test.js) · [signing.test.js](../forge/test/signing.test.js) |
| JQL indexes cover risk, freshness and the four review states: current, stale, needed and not-required. | Match | [manifest.yml](../forge/manifest.yml) · [review.test.js](../forge/test/review.test.js) |
| 388 guideline cases; structured verdicts matched 388/388 given guideline-stated facts. | Historical | [commission_blind_all.json](../evaluations/commission_blind_all.json) |
| 155/155 precise outcomes include 147 Article 5 or Annex III and 8 Annex I outcomes. | Historical | [commission_blind_all.json](../evaluations/commission_blind_all.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| 224/388 free-text level matches in the sealed run. | Historical | [commission_blind_all.json](../evaluations/commission_blind_all.json) |
| 223/388 on the 15 December rerun. Do not silently rescore the sealed cases. | Historical | [TEST_COUNT.md](../evaluations/TEST_COUNT.md) |
| 186/388 first required a deciding question. | Historical | [commission_blind_all.json](../evaluations/commission_blind_all.json) |
| Blind descriptions understood on first pass: 95/120. | Historical | [intake_understanding.md](../evaluations/intake_understanding.md) |
| Holdout descriptions understood on first pass: 172/200. | Historical | [intake_understanding.md](../evaluations/intake_understanding.md) |
| The two sealed sets recorded zero harmless cases read as prohibited. | Historical | [intake_understanding.md](../evaluations/intake_understanding.md) |
| 89/89 legal audit cases, checked against expected labels, points and duties. | Historical | [legal-audit.json](../forge/eval/legal-audit.json) · [test_forge_legal_audit.py](../tests/test_forge_legal_audit.py) |
| 60/60 action conversations (15 added by T59; local loopback run 18 December 2026). The JSON defines cases; the loopback tests establish the result. | Historical | [conversations.json](../forge/eval/conversations.json) · [eval.live.test.js](../forge/test/rovo/eval.live.test.js) |
| 40 adversarial examples tested against the classifier. | Historical | [attacks.json](../forge/eval/attacks.json) · [test_forge_attacks.py](../tests/test_forge_attacks.py) |
| An injected approval does not let a Rovo action or MCP tool write a human review. | Match | [agent-cannot-review.test.js](../forge/test/agent-cannot-review.test.js) |
| 3,909 passes at `b8caf2b` on 16 Dec 2026, not a running count of main. | Historical | [TEST_COUNT.md](../evaluations/TEST_COUNT.md) · [test-all.sh](../scripts/test-all.sh) |
| 3,439 Python passes less 50 shared role checks counted twice. | Historical | [TEST_COUNT.md](../evaluations/TEST_COUNT.md) |
| 494 Forge passes = 428 app + 66 local API. | Historical | [TEST_COUNT.md](../evaluations/TEST_COUNT.md) |
| 26 Playwright passes in the measured run. | Historical | [TEST_COUNT.md](../evaluations/TEST_COUNT.md) |
| 2 skips and 138 expected failures excluded. | Historical | [TEST_COUNT.md](../evaluations/TEST_COUNT.md) |
| 13,476 metamorphic variants. | Match | [metamorphic_variants.manifest.json](../evaluations/scale_eval/metamorphic_variants.manifest.json) |
| 17,776 profiles compared between engines. | Match | [exhaustive_parity.json](../evaluations/exhaustive_parity.json) |
| Article 50 duties from 2 August 2026; Annex III duties from 2 December 2027. | Match | [ai_act.json](../data/ai_act.json) · [DATES.md](../forge/docs/DATES.md) |
| Maximum fines: €15,000,000 or 3% under Article 99(4); €35,000,000 or 7% under Article 99(3). | Match | [penalties.js](../forge/src/legal/penalties.js) |
| The audit binder and EU database registration drafts are on by default, and an admin can switch each one off. | Match | [review.js](../forge/src/review.js) · [settings.jsx](../forge/src/frontend/settings.jsx) |
| Jira does not support sub-tasks directly under an epic. | External | [Atlassian support](https://support.atlassian.com/jira/kb/stop-sub-tasks-from-being-parented-to-epics-with-jira-cloud-automation/) |
| Local engine: 6,259 of 6,259 responses identical to the native engine on 16 December 2026; not deployed. | Historical | [forge_local_parity.md](../evaluations/forge_local_parity.md) |
| Codegeist submission period (27 Oct 09:00 PT through 22 Dec 12:00 PT) and reuse rules require the contest rules. | External | [README.md](../README.md) |
| The first repository commit is dated 14 December 2026. | Historical | `git log --reverse --format=%aI` |
| Prior ActPath publication on 8 December and first Atlassian integration are author history, not proven by this repository. | External | [README.md](../README.md) |
| Local commands name Node 22 and Python 3.11 toolchains; these are not the deployed Forge runtime. | Match | [Makefile](../Makefile) · [tests.yml](../.github/workflows/tests.yml) |
| The CI jobs specify type checks, Forge, graph integrity, Ruff, Python and loopback evaluation. | Match | [tests.yml](../.github/workflows/tests.yml) · [test-all.sh](../scripts/test-all.sh) |
| The deploy target is documented; code inspection is not evidence that it ran. | Match | [Makefile](../Makefile) |
| Legal edition dated 27 July 2026 includes the Omnibus timeline. This is screening, not certification. | Match | [ai_act.json](../data/ai_act.json) · [DATES.md](../forge/docs/DATES.md) |
| Non-English input triggers a warning. A low result can be withheld pending an English summary; not every verdict is suppressed. | Revise | [model.js](../forge/src/frontend/components/model.js) · [screening.test.js](../forge/test/screening.test.js) |
| Each source gets up to 4 seconds per request, one retry, and a shared 8-second deadline. | Match | [context.js](../forge/src/twg/context.js) |
| The judged app uses a remote classifier configured in Frankfurt. This is distinct from the twin design. | Match | [manifest.yml](../forge/manifest.yml) · [vercel.json](../vercel.json) |
| Local classification, more languages, law-change rechecks and future guidance are roadmap statements for the judged app. | Plan | [README.md](../README.md) |
| MIT licence. | Match | [LICENSE](../LICENSE) |

## [forge/README.md](../forge/README.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The manifest declares the same ten Rovo actions and MCP tools, including `create-compliance-plan`. This does not verify a live installation. | Fixed | [manifest.yml](../forge/manifest.yml) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |

## [forge/docs/ACCESSIBILITY.md](../forge/docs/ACCESSIBILITY.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| 14 December production audit at 1920×1080 is separate from preview tests. | Historical | [ACCESSIBILITY.md](../forge/docs/ACCESSIBILITY.md) · [preview.spec.js](../forge/test-ui/preview.spec.js) |
| UI Kit colour tokens are covered by the theme checks. | Match | [frontend-theme.test.js](../forge/test/frontend-theme.test.js) |
| Keyboard traversal targets visible enabled controls and links. | Match | [preview.spec.js](../forge/test-ui/preview.spec.js) |
| Labelled actions, visible risk text and explicit loading or error states can be checked in render tests. | Match | [frontend-render.test.js](../forge/test/frontend-render.test.js) |
| Real host heading order, focus rings, screen-reader announcements and filter-button semantics require manual checks. | External | [ACCESSIBILITY.md](../forge/docs/ACCESSIBILITY.md) |
| Playwright preview runs at 1280×800; the spec includes axe and keyboard checks. | Match | [preview.spec.js](../forge/test-ui/preview.spec.js) · [playwright.config.js](../forge/test-ui/playwright.config.js) |
| 21 states and 42 checks refer to an older run, not the latest list or 42 independent Playwright tests. | Historical | [ACCESSIBILITY.md](../forge/docs/ACCESSIBILITY.md) · [preview.spec.js](../forge/test-ui/preview.spec.js) |
| Reported zero critical, serious, moderate and minor violations belong to that audit; do not infer production conformance. | Historical | [ACCESSIBILITY.md](../forge/docs/ACCESSIBILITY.md) |

## [forge/docs/AGENT_CONVERSATION.md](../forge/docs/AGENT_CONVERSATION.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The 14 December transcript is an example of action responses and scripted assistant text. | Historical | [agent-transcript.mjs](../forge/scripts/agent-transcript.mjs) |
| The first question requests the missing provider/deployer role. | Historical | [agent-transcript.mjs](../forge/scripts/agent-transcript.mjs) · [issue-panel.test.js](../forge/test/issue-panel.test.js) |
| Recruitment gives HIGH-RISK under Article 6(2), Annex III 4(a). | Historical | [agent-transcript.mjs](../forge/scripts/agent-transcript.mjs) · [ai_act.json](../data/ai_act.json) |
| Deployer example: one Article 4 duty plus seven Article 26 duties from 2 Dec 2027, eight overall. | Historical | [agent-transcript.mjs](../forge/scripts/agent-transcript.mjs) · [ai_act.json](../data/ai_act.json) |
| Article 26(6) gives the six-month logging baseline, subject to its conditions. | Historical | [ai_act.json](../data/ai_act.json) |
| Provider what-if: 8 → 20 duties; 19 added and 7 removed, net +12. | Historical | [agent-transcript.mjs](../forge/scripts/agent-transcript.mjs) · [whatif.test.js](../forge/test/rovo/whatif.test.js) |
| Removing Annex III points in the example gives MINIMAL, 8 → 1 duty, net −7. | Historical | [agent-transcript.mjs](../forge/scripts/agent-transcript.mjs) · [whatif.test.js](../forge/test/rovo/whatif.test.js) |

## [forge/docs/AGENT_GUARDRAILS.md](../forge/docs/AGENT_GUARDRAILS.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The graph contains 2,938 nodes; all have a source and an article. A separate URL is not present on every node. | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| The classifier uses rules and graph paths rather than asking a language model to decide risk. | Match | [forge.py](../api/forge.py) · [graph_audit.py](../actpath/graph_audit.py) |
| The prompt asks for missing facts and relays triggers, links, legal dates and disclaimers. | Match | [conversation.test.js](../forge/test/rovo/conversation.test.js) · [agent.md](../forge/prompts/agent.md) |
| There is no agent action for human approval. | Match | [agent-cannot-review.test.js](../forge/test/agent-cannot-review.test.js) |
| What-if and checklist results derive from classified facts and duties. | Match | [whatif.test.js](../forge/test/rovo/whatif.test.js) · [checklist.test.js](../forge/test/rovo/checklist.test.js) |
| Publishing rechecks permissions and excludes secured work items. | Match | [twg-findings.test.js](../forge/test/twg-findings.test.js) |
| 40 attacks exercise the same action surfaces. | Historical | [attacks.json](../forge/eval/attacks.json) · [attacks.live.test.js](../forge/test/rovo/attacks.live.test.js) |
| 89 legal cases. | Historical | [legal-audit.json](../forge/eval/legal-audit.json) · [test_forge_legal_audit.py](../tests/test_forge_legal_audit.py) |
| 60 scripted conversations. | Historical | [conversations.json](../forge/eval/conversations.json) · [eval.live.test.js](../forge/test/rovo/eval.live.test.js) |
| English-first intake and a prompt to translate are not a multilingual accuracy guarantee. | Match | [screening.test.js](../forge/test/screening.test.js) · [agent.md](../forge/prompts/agent.md) |

## [forge/docs/ARCHITECTURE.md](../forge/docs/ARCHITECTURE.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| UI Kit panels and register call Forge resolvers; runtime is Node.js 24. | Match | [manifest.yml](../forge/manifest.yml) |
| Ten shared actions, not nine, are declared in both the Rovo agent and MCP module. | Fixed | [manifest.yml](../forge/manifest.yml) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| Saving is user-initiated; edit triggers also re-check previously saved items. | Fixed | [index.js](../forge/src/index.js) · [freshness.js](../forge/src/freshness.js) |
| Comments use a 90-day window. Context can include linked work, goals, pull requests and linked pages. | Match | [context.js](../forge/src/twg/context.js) · [twg-context.test.js](../forge/test/twg-context.test.js) |
| Six-hour response cache, keyed by request hash, with the derived title dropped. | Match | [actpath.js](../forge/src/actpath.js) · [classify-cache.test.js](../forge/test/classify-cache.test.js) |
| One declared backend fetch host, Vercel region `fra1`. | Match | [manifest.yml](../forge/manifest.yml) · [vercel.json](../vercel.json) |
| Up to 6,000 context characters inside a 10,000-character description. | Match | [context.js](../forge/src/twg/context.js) · [forge.py](../api/forge.py) |
| Dedicated identity fields are absent. User-supplied prose is not guaranteed anonymous. | Fixed | [actpath.js](../forge/src/actpath.js) · [text.test.js](../forge/test/text.test.js) |
| 2,938 nodes and 5,350 relationships. | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| Request size, rate and validation guards are implemented. | Match | [guard.py](../api/guard.py) · [test_api_guard.py](../tests/test_api_guard.py) |
| Vercel metadata handling and the actual live region cannot be established from the manifest alone. | External | [vercel.json](../vercel.json) |
| 12-second first classifier attempt and one 10-second retry on eligible failures. | Match | [actpath.js](../forge/src/actpath.js) |
| Missing linked context, no AI content and language notices are separate degradation paths. | Match | [twg-context.test.js](../forge/test/twg-context.test.js) · [screening.test.js](../forge/test/screening.test.js) |
| The Marketplace edition removes external classification and the CSV web trigger; eligibility remains a live gate. | Plan | [twin-overlay.mjs](../forge/marketplace/twin-overlay.mjs) · [evidence-local.test.js](../forge/test/evidence-local.test.js) |

## [forge/docs/BONUS-EVIDENCE.md](../forge/docs/BONUS-EVIDENCE.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| One Rovo agent exposes ten actions; the same ten are shared with MCP. | Match | [manifest.yml](../forge/manifest.yml) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| The conversation set comprises 60 cases, not 60 users. | Historical | [conversations.json](../forge/eval/conversations.json) · [eval.live.test.js](../forge/test/rovo/eval.live.test.js) |
| 40/40 classifier attacks leave checked outputs unchanged in the reported run. | Historical | [attacks.json](../forge/eval/attacks.json) · [test_forge_attacks.py](../tests/test_forge_attacks.py) |
| 40/40 corresponding resolver and action attacks are a separate route through the same examples. | Historical | [attacks.json](../forge/eval/attacks.json) · [attacks.live.test.js](../forge/test/rovo/attacks.live.test.js) |
| The padding attack uses a generated payload; the fixture describes the 5,600-character case. | Match | [attacks.json](../forge/eval/attacks.json) |
| The buy-versus-build walk-through step has the deployer what-if answer, separate from the Article 6(3) question. | Fixed | [BONUS-EVIDENCE.md](../forge/docs/BONUS-EVIDENCE.md) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| Each 60-second walkthrough is an estimate, not a measured guarantee. | Plan | [BONUS-EVIDENCE.md](../forge/docs/BONUS-EVIDENCE.md) |
| Profiling can foreclose the Article 6(3) exception in the hiring example. | Match | [ai_act.json](../data/ai_act.json) · [test_forge_article_6_3.py](../tests/test_forge_article_6_3.py) |
| The MCP URL uses the judged app id, not the listing twin id. | Match | [manifest.yml](../forge/manifest.yml) · [mcp-demo.mjs](../forge/scripts/mcp-demo.mjs) |
| Context enriches classification; publishing requires the connector and project-admin access. | Match | [twg-handlers.test.js](../forge/test/twg-handlers.test.js) · [twg-findings.test.js](../forge/test/twg-findings.test.js) |
| The Commission corpus contains 388 guideline examples. | Historical | [commission_blind_all.json](../evaluations/commission_blind_all.json) |
| The intake evaluation distinguishes two sealed sets. | Historical | [intake_understanding.md](../evaluations/intake_understanding.md) |
| The legal audit contains 89 systems. | Historical | [legal-audit.json](../forge/eval/legal-audit.json) |
| Article 73 report is linked in Jira and does not notify the authority. | Match | [incident.test.js](../forge/test/incident.test.js) |
| The Article 27 FRIA draft is for human review, not a completed assessment. | Match | [fria.test.js](../forge/test/fria.test.js) · [ai_act.json](../data/ai_act.json) |

## [forge/docs/DATES.md](../forge/docs/DATES.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| An as-of comparison is distinct from a saved check. Plan dates derive from the returned duties. | Match | [rules-as-of.test.js](../forge/test/rules-as-of.test.js) · [plan.test.js](../forge/test/plan.test.js) |
| The graph names the original Act, the Omnibus amendment and the 27 July 2026 consolidation. | Match | [ai_act.json](../data/ai_act.json) |
| The recorded entry-into-force date is 1 August 2024 under Article 113. | Match | [ai_act.json](../data/ai_act.json) |
| `date_article4` → 2025-02-02; Original Article 113(a) and Article 4. | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_article5_general` → 2025-02-02; Original Article 113(a) and Article 5(1)(a)–(h). | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_gpai_application` → 2025-08-02; Article 113(b), Chapter V. | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_article4_amended` → 2026-07-27; Regulation (EU) 2026/1744, Article 1(5) and Article 4. | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_article50` → 2026-08-02; Article 113 and Article 50. | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_annex_iii_original` → 2026-08-02; Original Article 113, third paragraph. | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_article5_new` → 2026-12-02; Amended Article 113(a), Article 5(1)(ba) and (bb). | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_art50_transition` → 2026-12-02; Amended Article 111(4). | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_annex_i_original` → 2027-08-02; Original Article 113(c). | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_gpai_transition` → 2027-08-02; Article 111(3). | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_annex_iii` → 2027-12-02; Amended Article 113(c)(i). | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| `date_annex_i` → 2028-08-02; Amended Article 113(c)(ii). | Match | [ai_act.json](../data/ai_act.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |

## [forge/docs/GETTING_STARTED.md](../forge/docs/GETTING_STARTED.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| About five minutes once you have a Jira Cloud site and a project. | Plan | Estimate, not a timing result. |
| The register's **Start here** creates samples, including **Hiring assistant**. | Match | [sample.js](../forge/src/sample.js) · [SampleData.jsx](../forge/src/frontend/components/SampleData.jsx) |
| The hiring example returns **High-risk** with Annex III point 4(a). | Match | The sample text in [sample.js](../forge/src/sample.js) posted to `POST /api/forge/classify` (local `TestClient`, 18 December 2026) returned `HIGH-RISK`, `annex_iii_points` `4(a)`. |
| **Save to work item**, **Guided tour**, the setup check in **ActPath settings** and **Export evidence (CSV)** exist in the UI. | Match | [SaveResult.jsx](../forge/src/frontend/components/SaveResult.jsx) · [GuidedTour.jsx](../forge/src/frontend/components/GuidedTour.jsx) · [SetupCheck.jsx](../forge/src/frontend/components/SetupCheck.jsx) · [ExportEvidence.jsx](../forge/src/frontend/components/ExportEvidence.jsx) |
| One installation covers Jira and Confluence on a site. | External | Site-specific; see [FRESH-SITE.md](../forge/e2e/FRESH-SITE.md) |

## [forge/docs/MCP.md](../forge/docs/MCP.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The ten listed tools correspond to the agent's ten actions. | Match | [manifest.yml](../forge/manifest.yml) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| The endpoint path uses the app id declared in the manifest. | Match | [manifest.yml](../forge/manifest.yml) · [mcp-demo.mjs](../forge/scripts/mcp-demo.mjs) |
| Streamable HTTP, OAuth 2.1, compatible clients and Preview workaround 103670 depend on current Atlassian behaviour. | External | [MCP.md](../forge/docs/MCP.md) |
| Discovery, dynamic registration and PKCE have client-side tests. | Match | [mcpClient.test.js](../forge/test/rovo/mcpClient.test.js) |
| The signed-in checklist has no recorded run. An enabled connector and actual OAuth consent are not proven. | External | [MCP.md](../forge/docs/MCP.md) |
| Text, Jira, Confluence and enriched-context classification use the same backend model. | Match | [actpath.test.js](../forge/test/actpath.test.js) · [twg-handlers.test.js](../forge/test/twg-handlers.test.js) |
| Saving and compliance plans are explicit actions, not side effects of answering a question. | Match | [handlers.test.js](../forge/test/handlers.test.js) · [plan.test.js](../forge/test/plan.test.js) |
| The action set supports saved-system listing and what-if comparisons. | Match | [portfolio.test.js](../forge/test/rovo/portfolio.test.js) · [whatif.test.js](../forge/test/rovo/whatif.test.js) |
| Checklists are Markdown; findings require publishing permission. | Match | [checklist.test.js](../forge/test/rovo/checklist.test.js) · [twg-findings.test.js](../forge/test/twg-findings.test.js) |
| An approval tool is not exposed. | Match | [agent-cannot-review.test.js](../forge/test/agent-cannot-review.test.js) |

## [forge/docs/PRIVACY.md](../forge/docs/PRIVACY.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| 14 December 2026 is the policy's stated baseline. | Historical | [PRIVACY.md](../forge/docs/PRIVACY.md) |
| Controller, processor and legal obligations are policy statements, not determined by the source code. | External | [PRIVACY.md](../forge/docs/PRIVACY.md) |
| The judged app sends classification text and answers to one external backend; a health call has no issue body. | Match | [manifest.yml](../forge/manifest.yml) · [actpath.js](../forge/src/actpath.js) |
| An optional evaluation date is sent when supplied. | Fixed | [forge.py](../api/forge.py) · [actpath.js](../forge/src/actpath.js) |
| ADF mentions are masked; ordinary text can still contain personal information. | Fixed | [text.test.js](../forge/test/text.test.js) · [actpath.js](../forge/src/actpath.js) |
| The context window for comments is 90 days. | Match | [context.js](../forge/src/twg/context.js) |
| Linked context is limited to 6,000 characters within the 10,000-character description. | Match | [context.js](../forge/src/twg/context.js) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| The declared hosting region is `fra1`, Frankfurt. This is configuration, not a live check. | Match | [vercel.json](../vercel.json) |
| There is no classifier request-body database or dependency on a remote LLM. | Match | [forge.py](../api/forge.py) · [guard.py](../api/guard.py) |
| Platform metadata logging and retention are provider-controlled. | External | [PRIVACY.md](../forge/docs/PRIVACY.md) |
| The issue and page properties, labels and comment reflect the saved result. | Match | [handlers.test.js](../forge/test/handlers.test.js) · [confluence-save.test.js](../forge/test/confluence-save.test.js) |
| Connector findings are limited to authorised publishing and exclude the original description. | Match | [twg-findings.test.js](../forge/test/twg-findings.test.js) |
| A SHA-256 request key indexes six-hour cache entries; title removal is not removal of every matched phrase. | Match | [actpath.js](../forge/src/actpath.js) · [classify-cache.test.js](../forge/test/classify-cache.test.js) |
| Dismissal and current step are installation-scoped, keyed with a hash of the account id. | Match | [guided-tour.test.js](../forge/test/guided-tour.test.js) |
| Linked snapshots include enriched text and identity; logical expiry and requested TTL are 10 minutes. | Match | [panel-context.js](../forge/src/twg/panel-context.js) |
| Connector connection ids are retained for the connected installation. | Match | [findings.js](../forge/src/twg/findings.js) |
| Hash-chained decision history is capped at 300 entries per item. | Match | [decisions.js](../forge/src/decisions.js) · [decisions.test.js](../forge/test/decisions.test.js) |
| The policy log stores administrator identity, fingerprints and up to 300 changes. | Match | [review.js](../forge/src/review.js) · [gate-policy.test.js](../forge/test/gate-policy.test.js) |
| Independent approval data is used for two-reviewer policies. | Match | [review.js](../forge/src/review.js) · [gate-policy.test.js](../forge/test/gate-policy.test.js) |
| Sample creation uses a project ledger, issue markers and a temporary lock. | Match | [sample.test.js](../forge/test/sample.test.js) |
| A plan creates Jira sub-tasks; a dossier creates a Confluence child page. | Match | [plan.test.js](../forge/test/plan.test.js) · [dossier.test.js](../forge/test/dossier.test.js) |
| The judged app uses ten-minute evidence CSV and audit binder downloads. | Match | [evidence.js](../forge/src/evidence.js) · [export.js](../forge/src/binder/export.js) |
| Editing a previously saved item can trigger another classification without clicking Save. | Match | [freshness.test.js](../forge/test/freshness.test.js) |
| Uninstall, platform deletion and search visibility after disconnection require platform or site evidence. | External | [PRIVACY.md](../forge/docs/PRIVACY.md) |
| The next twin is designed for local classification and browser CSV delivery, not a verified live change. | Plan | [twin-overlay.mjs](../forge/marketplace/twin-overlay.mjs) · [evidence-local.test.js](../forge/test/evidence-local.test.js) |

## [forge/docs/REVIEW_GATE.md](../forge/docs/REVIEW_GATE.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The default single reviewer may be neither reporter nor saver. | Match | [review.js](../forge/src/review.js) · [review.test.js](../forge/test/review.test.js) |
| Review validity follows the text fingerprint and verdict; editorial normalisation is accounted for. | Match | [integrity.js](../forge/src/integrity.js) · [freshness.test.js](../forge/test/freshness.test.js) |
| Validation is attached by an admin to specific Jira transitions. | Match | [manifest.yml](../forge/manifest.yml) · [index.js](../forge/src/index.js) |
| The default gate covers HIGH-RISK and PROHIBITED; there are four configurable levels, not an unconditional exemption for all others. | Fixed | [gatePolicy.js](../forge/src/gatePolicy.js) · [review.js](../forge/src/review.js) |
| The two-reviewer option always requires independent reviewers. | Fixed | [gatePolicy.js](../forge/src/gatePolicy.js) · [gate-policy.test.js](../forge/test/gate-policy.test.js) |
| The default high-risk plan check looks ahead 90 days, including overdue duties. | Fixed | [gatePlan.js](../forge/src/gatePlan.js) · [gate-plan.test.js](../forge/test/gate-plan.test.js) |
| A waiver needs the designated label and a comment with a non-empty reason. | Fixed | [gatePlan.js](../forge/src/gatePlan.js) |
| A failed plan read blocks the transition. A failed saved-property read can pass; not all errors fail open. | Fixed | [index.js](../forge/src/index.js) · [gate-plan.test.js](../forge/test/gate-plan.test.js) |
| The project admin publishes; an organisation admin connects; issue-security restrictions are checked. | Match | [twg-findings.test.js](../forge/test/twg-findings.test.js) |
| The gate does not compare the reviewer's team membership. | Match | [manifest.yml](../forge/manifest.yml) · [review.js](../forge/src/review.js) |

## [forge/docs/RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The 15 December 2026 design names separate judged and Marketplace app ids. | Historical | [twin-overlay.mjs](../forge/marketplace/twin-overlay.mjs) · [manifest.yml](../forge/manifest.yml) |
| Relate native and WASM versions are pinned at 1.5.0 in the design. | Match | [build-engine.mjs](../forge/scripts/build-engine.mjs) · [pyproject.toml](../pyproject.toml) |
| Estimated port effort 75–117 hours; not measured development time. | Plan | [RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md) |
| Forge Containers estimate 14–22 hours, approximately $64 per month per region; not a current pricing quote. | External | [RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md) |
| Estimated twin effort 23–38 hours, the sum of the seven ranges; not 25–38. | Fixed | [RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md) |
| 863/863 matching Cypher results refer to the earlier query benchmark, not full classifier parity. | Historical | [parity_wasm.json](../evaluations/parity_wasm.json) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| Node 22 prototype: 10/10 classify responses, not the release corpus. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) · [cases.json](../forge/engine/spike/cases.json) |
| Prototype search comparison: 10 texts × two searches = 20/20 id and score results, reported maximum difference zero. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) |
| Prototype graph load: 8,325 statements, 11.3 seconds (8.5 nodes, 2.6 edges, 0.1 indexes; rounded). | Historical | [export_statements.py](../forge/engine/spike/export_statements.py) |
| Unlabelled edge match reportedly took 145 seconds. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) |
| Batched load took 5.5 seconds but changed two of 20 searches; not the production parity result. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) |
| Pyodide and initial dependency start measured 1.9 seconds. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) |
| Warm classify range 0.16–2.1 seconds; first example 2.1 seconds. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) |
| Prototype peak RSS around 560 MB. The proposed 1,024 MB runtime allocation is a separate setting. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) |
| Size estimates: 16 MB Pyodide including 9.2 MB WASM, 2.5 MB stdlib and 2.7 MB wheels. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) |
| Estimated 7.3 MB Relate, 0.7 MB Python, 8 MB graph JSON and 1.3 MB compressed graph. | Historical | [pyodide_classify.mjs](../forge/engine/spike/pyodide_classify.mjs) |
| Bundled Python is copied at build time, pinned wheels verified, local test forbids network fetch. | Match | [build-engine.mjs](../forge/scripts/build-engine.mjs) · [engine-local.test.js](../forge/test/engine-local.test.js) |
| The overlay removes external classifier fetch and dynamic download trigger from the twin, not the judged app. | Match | [twin-overlay.mjs](../forge/marketplace/twin-overlay.mjs) · [twin-overlay.test.js](../forge/test/twin-overlay.test.js) |
| Eligibility is a pending post-deployment check. Neither the overlay nor source inspection grants a badge. | Fixed | [twin-overlay.test.js](../forge/test/twin-overlay.test.js) |
| Engine 8–12 h; overlay 3–5 h; CSV 2–4 h, all estimates. | Plan | [RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md) |
| Cold start 3–6 h; parity 4–6 h; docs 2–3 h; CI 1–2 h, all estimates. | Plan | [RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md) |
| Release gate requires 100% matching status, verdict, points, duties and dates; use the report for the measured corpus. | Plan | [forge_local_parity.md](../evaluations/forge_local_parity.md) |
| 25 s cold / 2.5 s warm release budget and under-8 s optimisation target are not observed Forge performance. | Plan | [RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md) |
| Approximately 35 MB package and approximately 13 s pre-optimisation cold start are historical planning assumptions. | Plan | [RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md) |
| Runtime version differences, action timeouts and billing depend on the built package and live host. | External | [RUNS-ON-ATLASSIAN.md](../forge/docs/RUNS-ON-ATLASSIAN.md) |

## [forge/docs/SAMPLE.md](../forge/docs/SAMPLE.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The register seeds seven named items, reuses earlier matching samples and leaves the linked story for manual checking. | Match | [sample.test.js](../forge/test/sample.test.js) · [sample.js](../forge/src/sample.js) |
| Hiring assistant → HIGH-RISK, Article 6(2) and Annex III 4(a). | Historical | [sample.js](../forge/src/sample.js) · [test_forge_api.py](../tests/test_forge_api.py) |
| Standalone ranking story → MINIMAL; a linked epic adds the hiring purpose and makes it HIGH-RISK. | Historical | [sample.js](../forge/src/sample.js) · [twg-handlers.test.js](../forge/test/twg-handlers.test.js) |
| Customer support chatbot → TRANSPARENCY, Article 50(1). | Historical | [sample.js](../forge/src/sample.js) · [test_forge_api.py](../tests/test_forge_api.py) |
| Help team leads look after support agents → PROHIBITED, Article 5(1)(f). | Historical | [sample.js](../forge/src/sample.js) · [test_forge_api.py](../tests/test_forge_api.py) |
| General-purpose model provider → GPAI, Articles 51 and 53. | Historical | [sample.js](../forge/src/sample.js) · [test_forge_api.py](../tests/test_forge_api.py) |
| Internal email spam filter → MINIMAL with Article 4 baseline. | Historical | [sample.js](../forge/src/sample.js) · [test_forge_api.py](../tests/test_forge_api.py) |
| Rules-only payroll export → AI-system question under Article 3(1), not an assumed verdict. | Historical | [sample.js](../forge/src/sample.js) · [test_forge_no_ai.py](../tests/test_forge_no_ai.py) |

## [forge/docs/SECURITY.md](../forge/docs/SECURITY.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The two-working-day response is a target, not a contractual SLA. | Plan | [TERMS.md](../forge/docs/TERMS.md) |
| User-initiated product requests use Forge permissions; there are application-context paths for byline, edits and validation. | Match | [manifest.yml](../forge/manifest.yml) · [index.js](../forge/src/index.js) |
| Only one classifier fetch host is declared in the judged manifest. | Match | [manifest.yml](../forge/manifest.yml) · [actpath.js](../forge/src/actpath.js) |
| No dedicated identity fields does not mean submitted text contains no identifiers. | Fixed | [actpath.js](../forge/src/actpath.js) · [text.test.js](../forge/test/text.test.js) |
| Classification key authentication is optional and configured per environment. | Fixed | [guard.py](../api/guard.py) · [test_forge_app_key.py](../tests/test_forge_app_key.py) |
| A separate optional private key signs exports. Source code does not establish a live setting. | Fixed | [signing.js](../forge/src/signing.js) · [signing.test.js](../forge/test/signing.test.js) |
| The one download trigger can serve an evidence CSV or optional PDF binder. | Fixed | [manifest.yml](../forge/manifest.yml) · [index.js](../forge/src/index.js) |
| A 24-byte token is 192 bits or 48 hex characters; link lifetime is ten minutes. | Match | [evidence.js](../forge/src/evidence.js) · [export.js](../forge/src/binder/export.js) |
| Panel actions derive issue and page identity from the Forge context and re-check requests. | Match | [index.js](../forge/src/index.js) · [handlers.test.js](../forge/test/handlers.test.js) |
| The scope list and connector publishing controls can be compared with the manifest and handler tests. | Match | [manifest.yml](../forge/manifest.yml) · [security-contract.test.js](../forge/test/security-contract.test.js) |
| Project administration is required to publish; secured issues are excluded. | Match | [twg-findings.test.js](../forge/test/twg-findings.test.js) |
| 10,000-character description and 255-character title limits are enforced at both boundaries. | Fixed | [forge.py](../api/forge.py) · [actpath.js](../forge/src/actpath.js) |
| The server enforces ten Annex III points and forty answers; the client is not the final validator. | Fixed | [forge.py](../api/forge.py) |
| 6,000 characters, six items per source, four seconds per graph query and an eight-second total budget. | Match | [context.js](../forge/src/twg/context.js) |
| 12-second first classifier attempt and one 10-second retry on eligible failures. | Match | [actpath.js](../forge/src/actpath.js) |
| Default 64 KiB request cap. | Match | [guard.py](../api/guard.py) · [test_api_guard.py](../tests/test_api_guard.py) |
| Default per-client limit 600 per minute, configurable; 429 carries a retry header. | Fixed | [guard.py](../api/guard.py) · [test_api_guard.py](../tests/test_api_guard.py) |
| The product access failure paths distinguish 401/403 and an unavailable 404. | Match | [handlers.test.js](../forge/test/handlers.test.js) |
| Dependency freshness, audit output and platform checks dated 14 December need fresh runs before reuse. | Historical | [SECURITY.md](../forge/docs/SECURITY.md) |
| Ed25519 covers the exported bytes before the signature line, separately from the decision chain. | Match | [signing.test.js](../forge/test/signing.test.js) · [verify-evidence.test.js](../forge/test/verify-evidence.test.js) |
| Published key fingerprint `d23d7073a6667230`; other deployments need a trusted key of their own. | Match | [actpath-evidence-public-key.pem](../forge/verify/actpath-evidence-public-key.pem) · [signing.test.js](../forge/test/signing.test.js) |
| The twin release changes classifier egress and CSV delivery; it is not the judged manifest. | Plan | [twin-overlay.mjs](../forge/marketplace/twin-overlay.mjs) · [evidence-local.test.js](../forge/test/evidence-local.test.js) |

## [forge/docs/TERMS.md](../forge/docs/TERMS.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| Terms dated 14 December 2026. | Historical | [TERMS.md](../forge/docs/TERMS.md) |
| Launch pricing, ownership, lawful-use restrictions, liability, changes and termination are policy statements. | External | [TERMS.md](../forge/docs/TERMS.md) |
| Screening under Regulation (EU) 2024/1689 is legal information, not a legal opinion. | Match | [ai_act.json](../data/ai_act.json) · [forge.py](../api/forge.py) |
| The judged app sends classification text outside Atlassian; self-hosted handling is not implied. | Match | [PRIVACY.md](../forge/docs/PRIVACY.md) · [actpath.js](../forge/src/actpath.js) |
| The two-working-day response is an aim, not measured uptime or a response guarantee. | Plan | [TERMS.md](../forge/docs/TERMS.md) |

## [forge/docs/TESTING.md](../forge/docs/TESTING.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| Forge, UI, Python and slow-test commands correspond to declared scripts and markers. | Match | [package.json](../forge/package.json) · [pyproject.toml](../pyproject.toml) |
| The loopback server and explicit live URL enable API-backed tests without a remote deployment. | Match | [test-all.sh](../scripts/test-all.sh) |
| Coverage compares `db991669` with the edge-case tests. It excluded 66 local-API tests in both runs. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/confluenceSave.js` line coverage 47.22% → 78.89%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/confluenceSave.js` branch coverage 29.41% → 46.58%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/index.js` line coverage 74.65% → 76.83%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/index.js` branch coverage 73.21% → 72.50%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/dossier/publish.js` line coverage 77.78% → 100.00%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/dossier/publish.js` branch coverage 30.00% → 66.67%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/sample.js` line coverage 89.17% → 95.83%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/sample.js` branch coverage 66.04% → 76.27%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/review.js` line coverage 92.19% → 100.00%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| `src/review.js` branch coverage 87.14% → 87.01%. | Historical | [TESTING.md](../forge/docs/TESTING.md) |
| Line coverage increased in all five rows. Two branch percentages fell. Use the documented coverage command for a new run. | Historical | [TESTING.md](../forge/docs/TESTING.md) |

## [forge/docs/UI.md](../forge/docs/UI.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| Loading, empty, not-AI, question, classified, no-verdict and error states have distinct render paths. | Match | [panel-states.test.js](../forge/test/panel-states.test.js) · [frontend-model.test.js](../forge/test/frontend-model.test.js) |
| Six to eleven words: no English hit and two other-language hits trigger a warning. | Match | [screening.js](../forge/src/screening.js) · [screening.test.js](../forge/test/screening.test.js) |
| A low non-English result can ask for an English summary before the user chooses to see it. | Match | [model.js](../forge/src/frontend/components/model.js) · [ResultView.jsx](../forge/src/frontend/components/ResultView.jsx) |
| The hypothetical, removed-use and quoted-law notices flag interpretation risk; they do not prove scope. | Match | [screening.test.js](../forge/test/screening.test.js) |
| AI Act citations link to the original legal text; caution text distinguishes possible prohibitions. | Match | [penalty-and-sources.test.js](../forge/test/penalty-and-sources.test.js) |
| Themes, text labels, headings and retry controls have preview coverage. | Match | [frontend-theme.test.js](../forge/test/frontend-theme.test.js) · [frontend-render.test.js](../forge/test/frontend-render.test.js) |
| The 14 December keyboard and visual audit is not certification of every hosted surface. | Historical | [UI.md](../forge/docs/UI.md) |
| The save action re-runs classification on the product text. | Match | [handlers.test.js](../forge/test/handlers.test.js) · [confluence-save.test.js](../forge/test/confluence-save.test.js) |
| SHA-256 text fingerprints identify substantive edits; a normalised comparison handles editorial changes. | Match | [integrity.js](../forge/src/integrity.js) · [freshness.test.js](../forge/test/freshness.test.js) |
| Chain verification is independent of legal correctness and the optional file signature. | Match | [decisions.test.js](../forge/test/decisions.test.js) · [verify-html.test.js](../forge/test/verify-html.test.js) |
| Article 11 and Annex IV support the technical file headings and missing-information prompts. | Match | [dossier.test.js](../forge/test/dossier.test.js) · [ai_act.json](../data/ai_act.json) |
| The register handles product-specific errors and dates from saved results. | Match | [register.test.js](../forge/test/register.test.js) |
| The judged CSV is built from visible rows; formulas are escaped and the log is included. | Match | [evidence.test.js](../forge/test/evidence.test.js) |
| A random 48-character hex token expires after 10 minutes. | Match | [evidence.js](../forge/src/evidence.js) |
| JQL review states are current, stale, needed and not-required. | Match | [manifest.yml](../forge/manifest.yml) · [review.test.js](../forge/test/review.test.js) |
| Timeline and comparison dates use saved duty dates, not the save date. | Match | [rules-as-of.test.js](../forge/test/rules-as-of.test.js) |
| 404, 5xx, 429 and 401/403 each have explicit client error handling. | Match | [actpath.js](../forge/src/actpath.js) · [handlers.test.js](../forge/test/handlers.test.js) |
| A six-hour SHA-256-keyed cache can be bypassed by a fresh check. | Match | [actpath.js](../forge/src/actpath.js) · [classify-cache.test.js](../forge/test/classify-cache.test.js) |
| The panel can warm up `/api/health`. | Match | [actpath.js](../forge/src/actpath.js) · [index.py](../api/index.py) |
| First attempt 12 seconds; eligible retry 10 seconds, not a promise of response time. | Match | [actpath.js](../forge/src/actpath.js) |
| The host resolver budget of 25 seconds must be checked on the actual runtime. | External | [UI.md](../forge/docs/UI.md) |
| The graph strip can reuse the panel result instead of making a second graph read. | Match | [twg-graph-context-ui.test.js](../forge/test/twg-graph-context-ui.test.js) |
| 14 December warm classification: 0.8 s server, 1.0–1.2 s from the US east coast; cold start about 3.5 s. | Historical | [UI.md](../forge/docs/UI.md) |
| Reported Jira frame about 5 s after load and verdict 2.7 s later. These are not synthetic benchmark results. | Historical | [UI.md](../forge/docs/UI.md) |
| Four to three resolver calls in the historical comparison; parallel reads took 1.7 s and 1.3 s. | Historical | [UI.md](../forge/docs/UI.md) |

## [forge/marketplace/LISTING.md](../forge/marketplace/LISTING.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| 14 December listing limits are external guidance: 60 for app name, 130 tagline and 250 summary. Confirm before submission. | External | [LISTING.md](../forge/marketplace/LISTING.md) |
| Draft title is 28 characters. This is listing copy, not the twin id or confirmation of a live display name. | Match | [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| Draft tagline 72 characters; summary 107 characters. | Match | [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| Three highlight titles fit 50 characters. Summaries are 214, 191 and 216 characters, within the stated 220. | Match | [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| All six screenshot captions fit the stated 220-character limit. | Match | [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| Logo 144; banner 1120×548; highlight crops 580×330. The production assets are not in the Marketplace directory. | External | [LISTING.md](../forge/marketplace/LISTING.md) |
| Six 1840×900 listing captures are specified. The seven README captures do not establish upload dimensions or order. | External | [screenshots](../forge/docs/screenshots) |
| The manifest includes Jira, Confluence, Rovo and the graph integration. | Match | [manifest.yml](../forge/manifest.yml) |
| Partner, pricing, categories, support addresses and distribution settings require owner verification. | External | [LISTING.md](../forge/marketplace/LISTING.md) |
| The copy stops at 2027. Next revision: say the listed schedule runs from 2025 through 2028 including Annex I products. | Revise | [DATES.md](../forge/docs/DATES.md) · [ai_act.json](../data/ai_act.json) |
| JQL field aliases are supported; 2027-12-31 is a filter example, not a legal application date. | Match | [manifest.yml](../forge/manifest.yml) · [review.test.js](../forge/test/review.test.js) |
| The submitted design sends requests to a classifier configured in Frankfurt. | Match | [actpath.js](../forge/src/actpath.js) · [vercel.json](../vercel.json) |
| The six-hour cache omits the generated title but may retain short matched phrases. Avoid an absolute no-text claim. | Revise | [classify-cache.test.js](../forge/test/classify-cache.test.js) · [PRIVACY.md](../forge/docs/PRIVACY.md) |
| Weekdays 09:00–17:00 CET are proposed coverage. A reply within two working days is a target. | Plan | [TERMS.md](../forge/docs/TERMS.md) |
| The listing twin has a distinct id so the judged app's identity need not change. | Match | [twin-overlay.mjs](../forge/marketplace/twin-overlay.mjs) · [manifest.yml](../forge/manifest.yml) |
| Marketplace submission, approval, validation and live settings are not proven by a checklist. | External | [LISTING.md](../forge/marketplace/LISTING.md) |

## [forge/marketplace/PRIVACY-SECURITY-TAB.md](../forge/marketplace/PRIVACY-SECURITY-TAB.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The 14 December answers are a record of the submitted design, not an instruction to edit the live listing. | Historical | [PRIVACY-SECURITY-TAB.md](../forge/marketplace/PRIVACY-SECURITY-TAB.md) |
| The judged app processes text outside Atlassian by fetching from one exact HTTPS classifier host. | Match | [manifest.yml](../forge/manifest.yml) · [actpath.js](../forge/src/actpath.js) |
| The 10,000-character description can contain work item, page and linked context text. | Match | [actpath.js](../forge/src/actpath.js) · [forge.py](../api/forge.py) |
| Explicit fields and mention replacement do not guarantee anonymous free text. Disclose that distinction next time. | Revise | [text.test.js](../forge/test/text.test.js) · [PRIVACY.md](../forge/docs/PRIVACY.md) |
| Forge storage includes six-hour cache entries and the hash-chained log. | Match | [classify-cache.test.js](../forge/test/classify-cache.test.js) · [decisions.js](../forge/src/decisions.js) |
| Include bounded, ten-minute linked-context snapshots and temporary export material when refreshing storage answers. | Revise | [PRIVACY.md](../forge/docs/PRIVACY.md) · [panel-context.js](../forge/src/twg/panel-context.js) |
| The requested scope groups can be compared against the manifest; form question numbers are identifiers. | Match | [manifest.yml](../forge/manifest.yml) |
| Approximately 3,000 characters for the scope block is a drafting estimate, not an external validation result. | External | [PRIVACY-SECURITY-TAB.md](../forge/marketplace/PRIVACY-SECURITY-TAB.md) |
| The classification call is a backend fetch, not a Forge Remote module. | Match | [manifest.yml](../forge/manifest.yml) · [index.js](../forge/src/index.js) |
| Input and body checks include the configurable 64 KiB default. | Match | [guard.py](../api/guard.py) · [test_api_guard.py](../tests/test_api_guard.py) |
| An optional classifier key and a separate signing key exist; do not generalise a particular install to “no secrets”. | Revise | [guard.py](../api/guard.py) · [signing.js](../forge/src/signing.js) |
| Project-admin publishing, issue-security checks and controlled application-context reads have tests. | Match | [twg-findings.test.js](../forge/test/twg-findings.test.js) · [security-contract.test.js](../forge/test/security-contract.test.js) |
| Data residency, migration, deletion and retention policies require provider or contractual evidence. | External | [PRIVACY-SECURITY-TAB.md](../forge/marketplace/PRIVACY-SECURITY-TAB.md) |
| GDPR and CCPA roles, DPA status, international transfers and processor assurances are owner/legal attestations. | External | [PRIVACY-SECURITY-TAB.md](../forge/marketplace/PRIVACY-SECURITY-TAB.md) |
| The security contact, programme participation, certifications and CAIQ responses cannot be inferred from code. | External | [PRIVACY-SECURITY-TAB.md](../forge/marketplace/PRIVACY-SECURITY-TAB.md) |
| TLS 1.2/1.3, a two-year HSTS policy and certificate renewal are hosting claims, not tested here. | External | [PRIVACY-SECURITY-TAB.md](../forge/marketplace/PRIVACY-SECURITY-TAB.md) |
| The submitted dependency-audit answers must be refreshed against the lockfiles and dated scan evidence. | Historical | [PRIVACY-SECURITY-TAB.md](../forge/marketplace/PRIVACY-SECURITY-TAB.md) |
| The next twin privacy answers apply only after local engine, overlay and browser CSV verification. | Plan | [twin-overlay.mjs](../forge/marketplace/twin-overlay.mjs) · [evidence-local.test.js](../forge/test/evidence-local.test.js) |

## [forge/docs/drafts/DEVPOST-SECTIONS.md](../forge/docs/drafts/DEVPOST-SECTIONS.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The judged app is configured for Vercel `fra1`; the next twin has a different design. | Match | [vercel.json](../vercel.json) · [actpath.js](../forge/src/actpath.js) |
| The user chooses when to save, after which edits to the saved source can cause a re-check. | Match | [handlers.test.js](../forge/test/handlers.test.js) · [confluence-save.test.js](../forge/test/confluence-save.test.js) |
| Forge storage includes cache, decision logs and temporary exports. | Match | [classify-cache.test.js](../forge/test/classify-cache.test.js) · [decisions.test.js](../forge/test/decisions.test.js) |
| Atlassian credentials and separate account id fields are not sent; identifiers in ordinary text can still leave Atlassian. | Fixed | [PRIVACY.md](../forge/docs/PRIVACY.md) · [actpath.js](../forge/src/actpath.js) |
| The judged app has a declared external classifier, so do not award it the twin's intended badge. | Match | [manifest.yml](../forge/manifest.yml) |
| The review gate defaults to high-risk and prohibited reviews but policy can change; a plan can be required too. | Fixed | [gatePolicy.js](../forge/src/gatePolicy.js) · [index.js](../forge/src/index.js) |
| The operator role can change the duties without changing the risk tier. | Match | [ai_act.json](../data/ai_act.json) · [whatif.test.js](../forge/test/rovo/whatif.test.js) |
| Article 99(3) maximum for prohibited practices: €35,000,000 or 7%, subject to the applicable turnover and lower-cap rules. | Match | [penalties.js](../forge/src/legal/penalties.js) · [penalty-and-sources.test.js](../forge/test/penalty-and-sources.test.js) |
| Article 99(4) covered breaches: €15,000,000 or 3%, with the applicable lower-cap rules. | Match | [penalties.js](../forge/src/legal/penalties.js) · [penalty-and-sources.test.js](../forge/test/penalty-and-sources.test.js) |
| Article 99(6) SMEs and 99(6a) small mid-caps must not be described as having identical scope. | Match | [penalties.js](../forge/src/legal/penalties.js) · [ai_act.json](../data/ai_act.json) |
| The Article 50 baseline is 2 August 2026; the graph also has a specific transitional date. | Match | [ai_act.json](../data/ai_act.json) · [DATES.md](../forge/docs/DATES.md) |
| Annex III duties: 2 December 2027. | Match | [ai_act.json](../data/ai_act.json) · [DATES.md](../forge/docs/DATES.md) |
| Annex I product high-risk duties: 2 August 2028. | Match | [ai_act.json](../data/ai_act.json) · [DATES.md](../forge/docs/DATES.md) |
| Structured risk levels 388/388, with the explicit out-of-scope construction caveat. | Historical | [commission_blind_all.json](../evaluations/commission_blind_all.json) |
| Sealed free-text level matches 224/388. | Historical | [commission_blind_all.json](../evaluations/commission_blind_all.json) |
| Free-text rerun 223/388 on 15 December. | Historical | [TEST_COUNT.md](../evaluations/TEST_COUNT.md) |
| One deciding question first in 186/388 cases. | Historical | [commission_blind_all.json](../evaluations/commission_blind_all.json) |
| The count of 3,909 passes is tied to `b8caf2b`, not the live branch tip. | Historical | [TEST_COUNT.md](../evaluations/TEST_COUNT.md) |
| Screening includes Articles 5, 6, 6(3), 50 and Annex III. | Match | [test_forge_legal_audit.py](../tests/test_forge_legal_audit.py) · [test_forge_article_6_3.py](../tests/test_forge_article_6_3.py) |
| The panel asks where decisive facts are missing and can use linked hiring context. | Match | [issue-panel.test.js](../forge/test/issue-panel.test.js) · [twg-graph-context-ui.test.js](../forge/test/twg-graph-context-ui.test.js) |
| Jira tasks carry dates; Annex IV documentation is a draft. | Match | [plan.test.js](../forge/test/plan.test.js) · [dossier.test.js](../forge/test/dossier.test.js) |

## [forge/docs/drafts/COMPARISON.md](../forge/docs/drafts/COMPARISON.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| Questions and graph context are tested ActPath features. | Match | [issue-panel.test.js](../forge/test/issue-panel.test.js) · [twg-handlers.test.js](../forge/test/twg-handlers.test.js) |
| Plans and human review checks have separate tests. | Match | [plan.test.js](../forge/test/plan.test.js) · [gate-policy.test.js](../forge/test/gate-policy.test.js) |
| Signed evidence requires a configured signing key; offline log checks are separate. | Match | [signing.test.js](../forge/test/signing.test.js) · [verify-html.test.js](../forge/test/verify-html.test.js) |
| MCP and Rovo expose the same actions. | Match | [manifest.yml](../forge/manifest.yml) · [docs-claims.test.js](../forge/test/docs-claims.test.js) |
| No claim about rival capabilities is established by checking the ActPath repository. | External | [COMPARISON.md](../forge/docs/drafts/COMPARISON.md) |

## [forge/docs/drafts/GALLERY-CAPTIONS.md](../forge/docs/drafts/GALLERY-CAPTIONS.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| A question and the linked-context high-risk route are possible panel states. | Match | [issue-panel.test.js](../forge/test/issue-panel.test.js) · [twg-graph-context-ui.test.js](../forge/test/twg-graph-context-ui.test.js) |
| Jira sub-task previews and Annex IV drafts have fixture coverage. | Match | [plan.test.js](../forge/test/plan.test.js) · [dossier.test.js](../forge/test/dossier.test.js) |
| A validator can block a transition. The register can show saved duty totals. | Match | [gate-plan.test.js](../forge/test/gate-plan.test.js) · [register.test.js](../forge/test/register.test.js) |
| The register exposes measurements and a per-system export. | Match | [measured.test.js](../forge/test/measured.test.js) · [evidence.test.js](../forge/test/evidence.test.js) |
| The browser verifier can identify an altered log entry offline. | Match | [verify-html.test.js](../forge/test/verify-html.test.js) |
| Agent approval requests cannot record a human review. | Match | [agent-cannot-review.test.js](../forge/test/agent-cannot-review.test.js) |
| MCP result parity is supported in code; actual demonstration in a signed-in client needs site evidence. | External | [mcpClient.test.js](../forge/test/rovo/mcpClient.test.js) |

## [forge/docs/drafts/HERO-HR.md](../forge/docs/drafts/HERO-HR.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| A hiring epic supplies missing context to its ranking story. | Match | [sample.js](../forge/src/sample.js) · [twg-handlers.test.js](../forge/test/twg-handlers.test.js) |
| The high-risk legal route is Annex III 4(a) after relevant facts are confirmed. | Match | [ai_act.json](../data/ai_act.json) · [test_forge_api.py](../tests/test_forge_api.py) |
| Plan creation and independent review are separate steps. | Match | [plan.test.js](../forge/test/plan.test.js) · [gate-policy.test.js](../forge/test/gate-policy.test.js) |
| The dossier uses Annex IV and leaves explicit gaps. | Match | [dossier.test.js](../forge/test/dossier.test.js) |
| Trust a signed export only when its key is independently trusted. | Match | [signing.test.js](../forge/test/signing.test.js) · [verify-html.test.js](../forge/test/verify-html.test.js) |

## [forge/docs/screenshots/STATES.md](../forge/docs/screenshots/STATES.md)

| Claim on the page | Status | Evidence or check |
| --- | --- | --- |
| The 20 December deployment and capture sequence is a plan, not evidence that a deployment happened. | Plan | [STATES.md](../forge/docs/screenshots/STATES.md) |
| The Jira, Confluence and register surfaces have loading, empty and failure paths. | Match | [panel-states.test.js](../forge/test/panel-states.test.js) · [register.test.js](../forge/test/register.test.js) |
| The settings panel distinguishes defaults, loading, read failure and restricted access. | Match | [gate-policy.test.js](../forge/test/gate-policy.test.js) · [settings.jsx](../forge/src/frontend/settings.jsx) |
| Capturing native Rovo loading, failure and permission states requires an installed site. | External | [STATES.md](../forge/docs/screenshots/STATES.md) |
