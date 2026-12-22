# Human review and the EU AI Act workflow gate

A saved ActPath result is a screening. On transitions with the validator enabled, the default policy requires
a human review for HIGH-RISK and PROHIBITED results. A HIGH-RISK result also needs a compliance plan by default.
The gate looks at saved results: it does not stop a work item that nobody has checked and saved.

<img src="screenshots/review-and-gate.png" width="480" alt="The review card says that a colleague must press Mark reviewed, and shows what Jira would say when the gate blocks Done">

The picture is the app's own component with sample data.

## Review (issue panel)

- After **Save to work item**, the verdict shows **Needs human review**. **Open review** goes to the **Review** tab, with
  the **Mark reviewed** button.
- **Separation of duties (on by default):** the reviewer may be neither the work item's reporter nor the person who
  saved the result, in the panel, through the Rovo agent or through an MCP client. The panel says so and disables
  the button for them. Reporter is an ordinary Jira field; the work item's history shows who changed it.
- The review is stored on the work item (issue property `actpath-review`): reviewer account, time, the verdict
  reviewed, and a SHA-256 hash of the work item's own text (`src/integrity.js`). If the description or the saved
  verdict changes later, the review is **out of date** and must be repeated.
- Anyone who can edit a work item can also write its properties through Jira's REST API. ActPath therefore keeps its
  own copy of every review in Forge storage. The gate, the panel, the register and its exports count a review only
  when the app recorded it, with the verdict and text it was recorded for.

## Workflow gate (`jira:workflowValidator` "EU AI Act review (ActPath)")

- A Jira admin adds it to a transition (for example into Done): Project settings > Workflows > Edit > transition >
  Validate details > EU AI Act review (ActPath).
- An item ActPath never saved a result on passes. A site admin can set review and plan requirements separately for
  PROHIBITED, HIGH-RISK, TRANSPARENCY and MINIMAL. A two-reviewer policy always requires independent reviewers.
- The gate follows the last saved result. A person who saves again with other answers in the panel replaces that result,
  and the decision log keeps every save. A review of the earlier result is then out of date. The Rovo agent and MCP
  clients cannot do this: while the text is the same, they cannot replace a result the gate holds with one it does not
  hold.
- Deleting the saved result or rewriting its risk level outside ActPath does not lift the gate. The decision log in
  Forge storage still holds the last verdict the app saved. If the policy covers that verdict, the transition is
  blocked until someone saves the result again in the panel. The same happens after the Rovo agent or an MCP client
  saves a different risk level from the Confluence installation, which cannot write to Jira's log. Its answer says so.
- Where a plan is required, create it first. Open duties due within 90 days of today, or of a later evaluation
  date, block the transition unless waived with both the `actpath-waived` label and a comment starting with `Waiver reason:`
  followed by a reason. The gate uses the Jira due date, falling back to the date in the duty description.
- If Jira cannot read the saved result, the validator logs the error and lets the transition through. A failed
  plan check blocks the transition. A review read error also blocks it when two reviews or a plan are required.

## Settings (Jira settings > Apps > ActPath settings)

| Setting | Default | Effect |
|---|---|---|
| Workflow gate | On | Off: the validator always passes. |
| Independent reviewer | On | Off: the reporter or saver may review under a single-reviewer policy. |
| Review rules, one row per risk level | Human review for PROHIBITED and HIGH-RISK, compliance plan for HIGH-RISK | Each row has three switches: **Human review**, **Second reviewer** and **Compliance plan**. |

Settings live in Forge app storage (`actpath-settings`) and can only be changed from the admin page. That storage is not
shared between Jira and Confluence, so Confluence has its own page, Confluence settings > ActPath settings, for the EU
database registration drafts. The gate and the reviews use the Jira settings only.

## Published findings and team membership

A project admin can publish a checked work item's finding to the ActPath connector. Once an organisation admin
connects it, the finding can appear in Atlassian search and Rovo. It contains the verdict, duties, citations and
a link back to the work item. The app declines to publish work items with an issue security level. The
[Teamwork Graph guide](../TEAMWORK_GRAPH.md) explains how to connect or withdraw a finding.

The review gate checks the reviewer, reporter and person who saved the result. It does not have permission to
compare team membership. That would require the Atlassian Team and User read scopes in the
[Teamwork Graph scope reference](https://developer.atlassian.com/platform/teamwork-graph/scopes/), plus a
query that reads the team relationship.
