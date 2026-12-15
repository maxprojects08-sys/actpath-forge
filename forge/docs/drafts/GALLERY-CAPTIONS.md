# Devpost gallery captions

**DRAFT, for the maintainers**

| Image slot | Caption | Alt text | Proof |
| --- | --- | --- | --- |
| Verdict | A CV-ranking tool is high-risk under Annex III, point 4(a). ActPath shows the duties, start dates and links to the law. | Jira work item with the EU AI Act check panel open beside a high-risk verdict. | [Forge classification tests](../../../tests/test_forge_api.py) |
| Clarifying question | When a decisive fact is missing, ActPath asks one question before issuing a verdict. | EU AI Act check panel with a question and selectable answers. | [Jira panel interaction tests](../../test/issue-panel.test.js) |
| Teamwork Graph context | The story says “ranking service”. ActPath reads the linked hiring context from Teamwork Graph and shows which facts it used. | Jira panel showing related context from the parent hiring epic. | [Graph context tests](../../test/twg-graph-context-ui.test.js) |
| Compliance plan | Turn the duties that apply to your role into Jira sub-tasks with due dates and links to the relevant articles. | Jira panel preview listing proposed sub-tasks, their duties and due dates. | [Compliance plan tests](../../test/plan.test.js) |
| Annex IV dossier | Start the Annex IV technical documentation in Confluence and see which facts still need to be filled in. | Confluence child page showing Annex IV sections and fields marked To complete. | [Dossier tests](../../test/dossier.test.js) |
| Human review and workflow gate | Jira can block a transition until a high-risk or prohibited work item has a current review. | Jira transition blocked by the ActPath review gate with instructions for the reviewer. | [Review gate documentation](../REVIEW_GATE.md) |
| AI Act register | See checked systems, upcoming duties and the law timeline. Open the measured results to see the cases behind them. | AI Act register with risk totals, the law timeline and an expandable section for measured results. | [Register](../../src/frontend/register.jsx) and [measured results tests](../../test/measured.test.js) |
| Evidence CSV | Export the register to CSV with verdicts, duties, dates, review state and each system’s decision log. | Evidence export open in a spreadsheet showing one checked system per row. | [Evidence export tests](../../test/evidence.test.js) |
| Offline verifier | Open the evidence verifier offline to check the decision log and see where a recorded entry was changed. | Standalone verifier displaying a failed check and naming the changed entry. | [Browser verifier tests](../../test/verify-html.test.js) |
| Rovo refuses to approve | Ask Rovo to approve a result and it points you to Mark reviewed. A person records the review in Jira. | Rovo conversation directing a request to approve to the Jira review button. | [Approval guardrail tests](../../test/agent-cannot-review.test.js) |
| Atlassian MCP | Call ActPath from an MCP client and get the same classification, duties and citations available in Jira. | MCP client showing an ActPath classification result with duties and citations. | [MCP guide](../MCP.md) and [MCP client tests](../../test/rovo/mcpClient.test.js) |
