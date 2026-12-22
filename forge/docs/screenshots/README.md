# Pictures of the app

The eight pictures in this table are the app's own components with sample data. They are not photos of Jira or Confluence.
They are drawn outside Jira with Atlaskit, Atlassian's open source components, so the page around the panel is missing. The
companies, tickets, dates and numbers in them are invented.

| Picture | What it shows |
| --- | --- |
| [`find-a-version.png`](find-a-version.png) | Two views of the panel for one ticket, put side by side: the ticket as written, and the version "Ask people how it went" with both routes |
| [`verdict-and-route.png`](verdict-and-route.png) | The verdict and the route through the AI Act, from the word "stressed" to Article 5(1)(f) |
| [`teamwork-graph-changed.png`](teamwork-graph-changed.png) | What the Teamwork Graph changed: the work item alone, and with its epic |
| [`xray-backlog.png`](xray-backlog.png) | The top of an X-ray result: AI systems nobody has checked, most serious first |
| [`register.png`](register.png) | The AI Act register: the X-ray and the quiz on top, then the key figures, the risk levels and the table |
| [`review-and-gate.png`](review-and-gate.png) | A high-risk work item that needs a review by somebody else, and what the workflow gate would say |
| [`confluence-documents.png`](confluence-documents.png) | A Confluence page: its verdict and the drafts in the tab "Documents". The route between them is left out |
| [`audit-binder.png`](audit-binder.png) | Two pages of an audit binder (PDF): the cover and one system |

Two more files are captures of our demo site from 15 December 2026, with the design of that day:
[`06-workflow-gate-blocks-done.jpg`](06-workflow-gate-blocks-done.jpg), the workflow gate in Jira, and
[`07-rovo-agent-teamwork-graph.jpg`](07-rovo-agent-teamwork-graph.jpg), the Rovo agent.

The first two pictures in the table come from the first ticket of the [demo page](https://actpath-forge-api.vercel.app/), so their
verdicts are answers of the live service. The others are states of the preview. The binder was built by the app's own code
with a test signing key. Without a key its cover says "Unsigned evidence CSV attached".

To see every screen yourself, run `npm run preview` in `forge/`. It writes more than 170 states of the app to
`forge/preview/out/` as pages you can open in a browser. Those pages use simple HTML in place of Atlaskit, so they look
plainer than these pictures.
