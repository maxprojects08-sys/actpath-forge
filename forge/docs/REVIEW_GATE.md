# Human review and the EU AI Act workflow gate

A saved ActPath result is a screening. For HIGH-RISK and PROHIBITED results, ActPath adds the control that turns it
into a process: a person reviews the result, and Jira will not let the work item move on until they have.

## Review (issue panel)

- After **Save to work item**, the panel shows **Human review needed** with a **Mark reviewed** button.
- **Separation of duties (on by default):** the reviewer may be neither the work item's reporter nor the person who
  saved the result. The panel says so and disables the button for them.
- The review is stored on the work item (issue property `actpath-review`): reviewer account, time, the verdict
  reviewed, and a SHA-256 hash of the work item's own text (`src/integrity.js`). If the description or the saved
  verdict changes later, the review is **out of date** and must be repeated.

## Workflow gate (`jira:workflowValidator` "EU AI Act review (ActPath)")

- A Jira admin adds it to a transition (for example into Done): Project settings > Workflows > Edit > transition >
  Validate details > EU AI Act review (ActPath).
- Work items without a saved result, or with any verdict other than HIGH-RISK and PROHIBITED, always pass.
- HIGH-RISK and PROHIBITED items pass only with a current, independent review. Otherwise Jira shows why, naming the
  verdict and the articles (Article 5; Articles 14 and 26).
- A read failure lets the transition through and is logged, so a Jira hiccup never locks a whole site.

## Settings (Jira settings > Apps > ActPath settings)

| Setting | Default | Effect |
|---|---|---|
| Workflow gate | On | Off: the validator always passes. |
| Independent reviewer | On | Off: the reporter or saver may review (shown as "Self-review" on the panel). |

Settings live in Forge app storage (`actpath-settings`) and can only be changed from the admin page.

## Published findings and team membership

A project admin can publish a checked work item's finding to the ActPath connector. Once an organisation admin
connects it, the finding can appear in Atlassian search and Rovo. It contains the verdict, duties, citations and
a link back to the work item. The app declines to publish work items with an issue security level. The
[Teamwork Graph guide](../TEAMWORK_GRAPH.md) explains how to connect or withdraw a finding.

The review gate checks the reviewer, reporter and person who saved the result. It does not have permission to
compare team membership. That would require the Atlassian Team and User read scopes in the
[Teamwork Graph scope reference](https://developer.atlassian.com/platform/teamwork-graph/scopes/), plus a
query that reads the team relationship.
