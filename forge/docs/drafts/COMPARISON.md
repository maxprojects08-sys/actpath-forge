# How ActPath differs from AI Act register apps on the Marketplace

**DRAFT, for the maintainers**

| Capability | ActPath | Typical Marketplace AI Act register |
| --- | --- | --- |
| Classifies existing Jira and Confluence items | Classification from either work item or page. [Handler tests](../../test/handlers.test.js) | Not verified |
| Article citations per verdict | The result names the provisions that decide it and includes article links for duties. [Classification API tests](../../../tests/test_forge_api.py) | Not verified |
| Asks for missing facts | Shows one question before issuing a verdict when a decisive fact is missing. [Panel tests](../../test/issue-panel.test.js) | Not verified |
| Teamwork Graph context | The parent epic or linked work can supply facts that change the verdict. [Context tests](../../test/twg-handlers.test.js) | Not verified |
| Plan tasks follow legal dates | Jira sub-tasks carry the duty start date and a link to the source. [Plan tests](../../test/plan.test.js) | Not verified |
| Review gate | A saved high-risk or prohibited result can require a current independent human review. [Review gate](../REVIEW_GATE.md) | Not verified |
| Signed evidence and offline verification | Offline decision-log check. Signed verification is available after the signed-export change is deployed and the installation has a key. [Offline verifier](../../verify/verify.html) · [Signed exports PR](https://github.com/maxprojects08-sys/actpath-forge/pull/87) | Not verified |
| Rovo and MCP | The action and MCP surfaces use the same classification handlers. [MCP guide](../MCP.md) | Not verified |
