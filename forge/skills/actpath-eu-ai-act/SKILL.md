---
name: actpath-eu-ai-act
description: Check AI systems described in Jira work items, Confluence pages or plain text against the EU AI Act with the ActPath Forge MCP tools, ask the one decisive question when a fact is missing, compare what-if scenarios, and save results on work items.
---

# ActPath EU AI Act tools (Forge MCP)

ActPath answers EU AI Act questions (Regulation (EU) 2024/1689, as amended by Regulation (EU) 2026/1744) from a legal knowledge graph built from the official text. Every verdict, duty, date and article comes from a tool result. Do not add legal conclusions of your own, and end every answer that states a verdict or duties with "Legal information, not legal advice."

## Connect

The tools are served by the ActPath Forge app at `https://mcp.atlassian.com/forge/<appId>` (the UUID part of `app.id` in `forge/manifest.yml`). A site or org admin turns them on under Atlassian Administration → Apps → Sites → Connected apps → ActPath → Tools. Then, for example in Claude Code:

```sh
claude mcp add --transport http actpath https://mcp.atlassian.com/forge/<appId>
# run /mcp in Claude Code to sign in (OAuth 2.1), pick the site and approve the tools
```

`node forge/scripts/mcp-demo.mjs --print-config` prints these commands with the real app ID. Tool calls run as the signed-in user, so they only see the work items and pages that user can see.

## Tools

| Tool | Use it when | Key inputs |
|---|---|---|
| `classify-ai-system` | The user describes a system in words | `description` (required), `role`, `annexIiiPoints`, `answersJson`, `asOf` |
| `classify-jira-issue-with-context` | The system is described in a Jira work item (preferred): also reads the parent epic, linked items, comments, goals, pull requests and linked pages from Teamwork Graph | `issueKey`, `role`, `annexIiiPoints`, `answersJson` |
| `classify-jira-issue` | Same, from the work item alone; fallback when the Teamwork Graph tool errors | `issueKey`, plus the same optional inputs |
| `classify-confluence-page` | The system is described in a Confluence page | `pageId`, plus the same optional inputs |
| `compare-what-if` | "What if we stop profiling people / become the provider / a human decides?" | `change` (required, JSON object of the facts that differ), plus `description`, `issueKey` or `pageId` |
| `export-obligations-checklist` | "Give me a checklist", "export this", something to paste into Confluence, Jira or a PR | `description`, `issueKey` or `pageId`, plus `answersJson`, `asOf`. Returns `markdown` |
| `save-classification-to-issue` | The user asks to save, record or label the result | `issueKey`, same optional inputs. Writes an issue property, an `aiact-*` label and a comment |
| `create-compliance-plan` | The user asks to plan, track or assign the duties | `issueKey`, `confirm`, same optional inputs. Without `confirm` it returns a preview (`status: plan_preview`); with `confirm: true` it creates one sub-task per duty, due on its legal start date, and never duplicates one |
| `publish-finding-to-graph` | The user asks to publish or share the finding with the organisation | `issueKey`, same optional inputs. Needs the ActPath findings connector |
| `list-classified-issues` | Portfolio questions: "which AI work items are high-risk?", "what is due next?" | `projectKey`, `riskLabel` |

All inputs are strings. `role` is `provider` (builds the AI, or has it built, and offers or uses it under its own name or trademark, Article 3(3); a reseller is a distributor, not a provider) or `deployer` (uses an AI built by someone else). `annexIiiPoints` is a comma-separated list such as `4(a), 5(b)`, or `none`. `asOf` is `YYYY-MM-DD`.

## Workflow

1. Pick the tool for where the system is described. Pass the user's own words; do not summarise them first, since the wording is evidence.
2. If the result has `status: "needs_input"`, ask the user `question.question` and offer the `question.options` by their `label`. Never choose for the user. Call the same tool again with the chosen option's `answersJson` exactly as given: it already merges every earlier answer with that option's `facts`. Ask one question at a time.
3. If `status: "classified"`, answer in this order: `verdict.label` and `verdict.why`, quoting `verdict.triggers[0].quote` and its `provision` when present; the duties grouped by `appliesFrom` (in force first), each with its `article` linked to `url`; `nextDeadline`; and, if `candidateUses` is present, offer to re-check with the Annex III use the user confirms. Keep the result's `answersJson` and pass it unchanged in later calls about the same system.
   - If `verdict.label` is `PROHIBITED`, lead with the ban: the practice may be prohibited under the Article 5 point in `verdict.legal_basis`, Article 5 has applied since 2 February 2025, and the system must not be placed on the market, put into service or used in the EU unless an exception in Article 5 itself applies. Tell the user to stop and get a legal review, and do not present the other duties as a way to comply.
   - A `verdict.plain_label` that starts with "Potential" is a screening result: say so, and do not state it as a final legal conclusion.
   - `OUT OF SCOPE` means an Article 2 exclusion the user confirmed (military, defence or national security; sole scientific research; purely personal use): give `verdict.why`, and say the AI Act applies again if the use changes. A `HIGH-RISK` result with no duties citing Article 2(2) is a vehicle, aircraft, rail or marine product: its own type-approval rules carry the requirements.
   - If the result carries `languageNote` (the work item or page is not in English), do not present it as the answer: say ActPath reads English only, call `classify-ai-system` with a faithful English translation of the text, and present that result, saying you translated it.
4. For what-if questions call `compare-what-if` with only the facts that change in `change`, for example `{"profiles_natural_persons": true}`, `{"role": "provider"}`, `{"human_final_decision": true}` or `{"annex_iii_points": ["4(a)"]}`. Lead with `headline`, then list `dutiesAdded` and `dutiesRemoved` with their articles. If `complete` is false, say that only the first duties were compared. If it returns `needs_input`, `which` says whether the question is about the system as it is (`before`: call again with the option's `answersJson`) or the scenario (`after`: call again with the option's `change`). To continue with the scenario, pass its `scenarioAnswersJson` as `answersJson`. For "what would take it out of high-risk?", read `article63` from the classify result: if `open` is false give `whyClosed`; otherwise offer its `tasks` and run `compare-what-if` with the chosen task's `change`. Always add its `caveat` and `ifUsed` duties, and `deployerNote` for deployers; never state that the exception applies.
5. For questions about a date ("what applies on 2 August 2027?") pass `asOf`.
6. For a checklist or export, call `export-obligations-checklist` with the result's `answersJson` and show its `markdown` unchanged.
7. Call `create-compliance-plan` with `confirm: true` only after showing its preview and the user agreed. Only call `save-classification-to-issue` after the user asked to save. Afterwards give them the label and the JQL, for example `aiActRisk = "HIGH-RISK"`.
8. If a tool returns `status: "error"`, report the `error` text and do not guess the answer.
9. If the user asks for legal advice or a decision only a lawyer can make, say that ActPath gives legal information and point them to the cited articles.

## Facts you can set in `answersJson` or `change`

`role`, `annex_iii_points`, `human_final_decision`, `profiles_natural_persons`, `exception_no_significant_risk`, `exception_no_material_influence`, `exception_task_codes`, `possible_prohibited_practices`, `direct_human_interaction`, `generates_synthetic_content`, `emotion_recognition`, `biometric_categorisation`, `public_interest_text`, `uses_gpai_model`, `provides_gpai_model`, `uses_third_party_gpai_model`, `gpai_systemic_risk`, `annex_i_product`, `annex_i_non_safety_only_use`, `annex_i_failure_endangers_safety`, `annex_i_conformity_assessment_only_non_safety_risks`, `deployer_is_public_body`, `deployer_is_employer`, `used_at_workplace`, `deployer_provides_public_services`, `affected_person_explanation_trigger`, `scope_exclusion` (only as the scope question's options set it).

Only set a fact the user confirmed. A missing fact is not a "no": leave it out and let the tool ask.

## Examples

- "Is the CV ranker in AI-12 high-risk?" → `classify-jira-issue-with-context {"issueKey": "AI-12"}`.
- "We are building it, not buying it" after a role question → same tool, with the "We build it, or have it built, under our name" option's `answersJson`.
- "What if a recruiter always makes the final decision?" → `compare-what-if {"issueKey": "AI-12", "change": "{\"human_final_decision\": true}"}`.
- "Save that on the ticket" → `save-classification-to-issue {"issueKey": "AI-12", "answersJson": "<answersJson of the result>"}`.
- "Share this with the org" → `publish-finding-to-graph {"issueKey": "AI-12", "answersJson": "<answersJson of the result>"}`.
- "Make me a checklist I can paste into Confluence" → `export-obligations-checklist {"issueKey": "AI-12", "answersJson": "<answersJson of the result>"}`.
- "Which of our AI items are high-risk?" → `list-classified-issues {"riskLabel": "HIGH-RISK"}`.
