---
name: ai-act-screening
description: Screen a Jira work item, Confluence page or supplied description against the EU AI Act with ActPath. Use for risk levels, deciding questions, duties, dates and what-if comparisons.
compatibility: Jira and Confluence Cloud with ActPath installed; Claude Code or Cursor with ActPath MCP configured.
license: MIT
allowed-tools: classify-jira-issue-with-context classify-jira-issue classify-confluence-page classify-ai-system compare-what-if export-obligations-checklist
---

# EU AI Act screening with ActPath

Use the ActPath tools to obtain the verdict, duties, dates and legal citations. Only use facts the user supplied
or confirmed. Give legal information and end verdicts or duties with “Legal information, not legal advice.”

## Connect an MCP client

An Atlassian admin enables the ActPath tools. Use the site and account that own the Jira work or Confluence page.
The tools run with the signed-in user's access. Find setup steps and the endpoint in [MCP.md](../../docs/MCP.md).
Use the app UUID in [the Forge manifest](../../manifest.yml) to replace `<appId>`.

- **Claude Code.** Run `claude mcp add --transport http actpath https://mcp.atlassian.com/forge/<appId>`,
  then `/mcp` to complete OAuth and choose the Atlassian site.
- **Cursor.** Add a remote MCP server in Cursor's MCP settings. Use
  `{"mcpServers":{"actpath":{"url":"https://mcp.atlassian.com/forge/<appId>"}}}` in its MCP configuration.
  Complete the browser OAuth flow before using tools.
- **Rovo.** Select the ActPath EU AI Act agent inside Atlassian. The manifest declares its screening skill
  dependencies and the wider set of actions the agent is permitted to call.

## Pick the tool

| Tool | Use |
| --- | --- |
| `classify-jira-issue-with-context` | Jira work item. Read the issue and permitted linked context. |
| `classify-jira-issue` | Jira issue alone, including when graph context is unavailable. |
| `classify-confluence-page` | A Confluence page by ID. |
| `classify-ai-system` | A description from the user. Preserve their words as evidence. |
| `compare-what-if` | Compare only the facts that change, for example `{"profiles_natural_persons":true}`. |
| `export-obligations-checklist` | Return the tool's Markdown for a checklist the user can paste or share. |

If a tool returns a language notice, translate faithfully into English and say that you translated it. If the
result has `needs_input`, ask its single question and show the options. Pass the chosen option's `answersJson`
back exactly as given. If the tool fails, report its status. For a classified result, give its verdict and the
deciding provision, then the duties grouped by start date with their article links. For a prohibition, cite the
exact Article 5 provision and advise the user to seek legal review. Keep tentative verdict language.

On clients where the tools are available, use `save-classification-to-issue` when the user asks to save,
`create-compliance-plan` with confirmation only after preview, and `publish-finding-to-graph` only when asked
to share. Use `list-classified-issues` for the register. A person marks a human review in the Jira panel.

## Worked example

A Jira story says “Train the scoring model for the new ranking service.” Its parent epic describes ranking
job applicants for recruiters. Call `classify-jira-issue-with-context` with the story key. If the tool asks
about the role, offer the exact choices and send back the selected `answersJson`. For a high-risk result,
show Annex III, point 4(a), and the cited duties for the confirmed role. Name the parent epic as the source
of the hiring context when the tool reports that source. This path is covered in
[the Teamwork Graph handler tests](../../test/twg-handlers.test.js).
