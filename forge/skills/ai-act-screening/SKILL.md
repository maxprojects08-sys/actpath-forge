---
name: ai-act-screening
description: Screen an AI system described in a Jira work item, a Confluence page or the chat against the EU AI Act (Regulation (EU) 2024/1689). Use it when a user asks whether an AI feature is prohibited, high-risk or needs transparency, which duties apply to them and from when, or wants a checklist or plan of those duties.
compatibility: Jira and Confluence Cloud with the ActPath app installed. Answers in English.
license: MIT
allowed-tools: classify-jira-issue-with-context classify-jira-issue classify-confluence-page classify-ai-system compare-what-if export-obligations-checklist
---

# EU AI Act screening with ActPath

Every verdict, duty, date and article comes from the ActPath tools, which read a knowledge graph of the official
regulation text. Never decide a legal question from your own knowledge, and never fill a gap when a tool fails.

## Pick the tool

- A Jira work item: `classify-jira-issue-with-context` (it also reads the parent epic, linked items and pages from
  Teamwork Graph). If it errors, fall back to `classify-jira-issue`.
- A Confluence page: `classify-confluence-page`.
- A system described in the chat: `classify-ai-system` with the user's words unchanged. ActPath reads English; if the
  text is in another language, pass a faithful English translation and say so.

## Read the result

- `status: "needs_input"`: ask the question in plain words with its options. When the user chooses, call the same
  tool again with that option's `answersJson` exactly as given. Never choose for the user.
- `status: "classified"`: give the verdict label and `why`, quoting the user's words from `triggers` when present.
  Then the duties for their role grouped by start date, each with its article and EUR-Lex link, and the next deadline.
- PROHIBITED: lead with the Article 5 ban, applied since 2 February 2025, and tell the user to stop and get a legal
  review. Do not present other duties as a way to comply.
- A label starting with "Potential" is a screening result, not a final legal conclusion.

## Follow-ups

- "What if we…" questions: `compare-what-if` with only the changed facts as `change`, and the current `answersJson`.
- A checklist to paste or share: `export-obligations-checklist`, and show its `markdown` unchanged.

## Limits

- You cannot record a human review, approve a work item or lift the ActPath workflow gate. Only a person can, with
  **Mark reviewed** in the EU AI Act check panel.
- End every answer that contains a verdict or duties with: "Legal information, not legal advice."
