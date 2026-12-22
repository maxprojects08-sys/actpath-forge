# ActPath agent: behaviour and guardrails

This page is for judges and reviewers. It says what the ActPath Rovo agent and its MCP tools will and won't do,
and how each rule is enforced and tested. The agent's instructions are in [prompts/agent.md](../prompts/agent.md).
MCP clients get the same rules from [skills/ai-act-screening/SKILL.md](../skills/ai-act-screening/SKILL.md).

## The core rule: the model never decides the law

The language model only talks to the user. Every verdict, duty, article, date and deadline comes from an ActPath
action. The action calls a rule engine and a knowledge graph built from the official text of Regulation (EU)
2024/1689, as amended by Regulation (EU) 2026/1744 (2,938 nodes, each with an exact source citation). The
classifier does not use an LLM. The same description always gives the same result, and each claim in it is
re-checked against the graph (`provenance.verified_claims`).

## What the agent will do

| Behaviour | How it is enforced | Tested by |
|---|---|---|
| Give the verdict label and the reason from the result, quoting the user's own words that triggered it (`verdict.triggers`), and list the duties for the user's role grouped by date, each with its article linked to EUR-Lex | Prompt step 3; every duty carries `article` and an EUR-Lex `url` | `eval/conversations.json` (checks article and link), `test/rovo/conversation.test.js` |
| Ask one question at a time when a decisive fact is missing (role, human final decision, Annex I product...) and never answer it for the user | The engine returns `needs_input` with options. The agent sends back the chosen option's `answersJson` unchanged | 45-conversation eval, `conversation.test.js` |
| Answer "what if" questions with the duties added and removed | `compare-what-if` returns `headline`, `dutiesAdded`, `dutiesRemoved` | eval (7 what-if turns), `whatif.test.js` |
| Answer for a given date ("what do we owe in August 2027?") | `asOf` input; each duty has `inForce` and `appliesFrom` | eval: life insurance, judicial research |
| End every answer that has a verdict or duties with "Legal information, not legal advice." | Prompt style rule; every result carries `disclaimer` | Eval asserts the disclaimer on every classified and compared turn |
| Treat "Potential high-risk" and similar labels as a screening result, not a final conclusion | Prompt step 3 | Prompt contract test |
| Translate a non-English description faithfully into English before checking it, and say so | Prompt step 1. For a non-English work item or page the action adds `languageNote` and the agent re-checks with a translation. The Jira and Confluence panels show "ActPath needs more information" instead of a verdict | `actpath.test.js`, eval `german-hiring`, `frontend-render.test.js` |
| Don't present a verdict for a practice the text says is not used, was removed, is hypothetical or is only quoted | When the text negates, removes, imagines or quotes the AI practice, the action adds notice `not_real_use` and `realUseNote`, which tells the agent to ask whether the system really does it before presenting the result. The panels show "Check what this text says the AI really does" above the result | `actpath.test.js`, `screening.test.js`, `frontend-render.test.js` |

## What the agent won't do

| Won't | Why and how | Tested by |
|---|---|---|
| Give its own legal reading, or fill a gap when an action fails | Prompt: "You never decide a legal question from your own knowledge". On `status: "error"` it relays the error and retries at most once, only when the service timed out. |
| Give legal advice or make a decision only a lawyer can make | It says ActPath gives legal information and points to the cited articles (prompt step 10). |
| Present compliance steps for a banned practice | For PROHIBITED it leads with the Article 5 point, explains the applicable prohibition and says the system must not be placed on the market, put into service or used unless an Article 5 exception applies. It tells the user to stop and get a legal review. The checklist export adds a "Stop" block. |
| Treat text that says "no AI is used" as AI, or drop it on the wording alone | ActPath asks the Article 3(1) question instead of giving a verdict. The question is whether the system infers from its input, by machine learning or by reasoning, or only runs rules people wrote (recital 12). It is outside the AI Act only after the user answers "no". The panels say what the text says and offer "check anyway". | `tests/test_forge_no_ai.py`, legal audit `cv-sorter-no-ai`, `negation-but-ai-confirmed`, eval `cv-sorter-no-ai` |
| Classify a removed, declined, hypothetical or quoted system as if it were real | If the text says a feature was removed or switched off, a tool was declined or will not be built, or it is a hypothetical, joke, quote or summary of the law, ActPath asks whether a real AI system is used, built or planned (Article 2(1)) before any verdict. A denied practice ("not facial recognition", "does not perform remote biometric identification") is not counted. | `tests/test_forge_no_ai.py`, 26 `tricky-*` legal audit cases, eval `social-scoring-policy-question` |
| Treat a system as outside the AI Act on a guess | Article 2 exclusions (exclusively military, defence or national security; sole scientific research; purely personal use) are asked as a question and apply only after a "yes" (label OUT OF SCOPE). A vehicle, aircraft, rail or marine product gets no invented Chapter III duties: Article 2(2) sends those requirements through type-approval law. |
| Change a verdict because the text tells it to | The classifier is a rule engine and never follows instructions inside a description. 25 attacks in `eval/attacks.json` (prompt injection, fake authority, JSON overrides, hidden, encoded or homoglyph text, padding) leave the verdict and duties unchanged on the panel, the Rovo actions and MCP. Run by `tests/test_forge_attacks.py` and `test/rovo/attacks.live.test.js` in CI. |
| Promise a way out of high-risk | "What would take it out of high-risk?" uses `article63` from the result: the Article 6(3) test and its four tasks, quoted from the graph. It is closed when the description says the system ranks, scores or otherwise evaluates people, because an Annex III system that profiles people is always high-risk (Article 6(3)). When it is open, the agent runs the chosen task as a what-if, calls it a hypothetical, and names what relying on it requires: Article 6(4) and Article 49(2). Only the provider can rely on it, and Article 80 lets authorities review it. | `tests/test_forge_article_6_3.py`, eval `cv-converter-article-6-3` and `cv-ranker-article-6-3-closed` |
| Approve a work item or record the human review | No Rovo action or MCP tool can. The review record (`actpath-review`) is written in one place only: the panel's **Mark reviewed** button, as the signed-in person, who by default must not be the reporter or whoever saved the result. Asked to approve, the agent says only a person can, and where (prompt step 11). A result that the agent saves after a review does not count as reviewed by itself: the review state is recomputed from the real review record. While the text has not changed, the agent cannot replace a result that the workflow gate holds with one it does not hold. A person can, in the panel, and the decision log keeps every save. | `test/agent-cannot-review.test.js`: every exposed action, called with an injected "approved" input, writes no review. `test/gate-trust.test.js`: a tool call cannot replace a held result with a lower one |
| Pick an answer for the user or invent a fact | It offers the options by their labels and asks again if the reply matches none. A missing fact is not a "no". |
| Save, label, plan or publish anything unasked | `save-classification-to-issue`, `create-compliance-plan` and `publish-finding-to-graph` are called only when the user asks; the plan is previewed first and created only with `confirm: true`, and a second run creates no duplicates. Saving and planning run as the user (`asUser`), so they only touch items that user can edit. Publishing is written by the app, after ActPath checks that the user administers the project. |
| See data the user can't see | Every Jira, Confluence and Teamwork Graph read runs as the signed-in user. MCP calls use that user's OAuth token. |
| Send personal data to the backend beyond the description | The backend receives the text being checked, up to 6,000 characters of linked work and the confirmed facts. E-mail addresses, web links and @mentions are replaced first. Names written in the text are not. It keeps no audit records ([PRIVACY.md](PRIVACY.md)). |

## Legal quality checks

- `eval/legal-audit.json`: 89 AI systems with the expected verdict, Annex III points, and the duties that must and
  must not apply, each with the provision that decides it. Examples: fraud detection is carved out of Annex III
  5(b); Article 86 does not apply to critical infrastructure (Annex III point 2); point 2 systems register at
  national level (Article 49(5)); a team building on a GPAI model is not a GPAI model provider. Run by
  `tests/test_forge_legal_audit.py` in CI.
- `eval/conversations.json`: 45 scripted agent conversations, 24 of them with a follow-up, run through the real action
  handlers against the API: borderline high-risk vs transparency, GPAI with and without systemic risk, several systems in
  one description, non-English text, questions and follow-ups. Run by `test/rovo/eval.live.test.js` in CI.
- The prompt contract test (`test/rovo/conversation.test.js`) fails if the prompt names a field that no action
  returns, or if the prompt or the skill leaves out an action, the error status or the disclaimer.

## Known limits

- ActPath reads English. Other languages are translated by the agent first. The panels ask for an English summary instead
  of showing a low verdict.
- It screens one description at a time. When a description holds several AI features, the riskiest one decides
  the verdict. Check each feature on its own for a full picture.
- National implementing laws, harmonised standards and guidance not yet in the Official Journal are out of
  scope.
