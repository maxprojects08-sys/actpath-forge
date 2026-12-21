# Jira sample work items

The register action creates these work items under the `actpath-sample` label. Running it again reuses earlier
items with the same summary. The linked hiring story is left for the evaluator to check in its panel.

| Summary | Offline result | Deciding provision | What the example shows |
| --- | --- | --- | --- |
| Hiring assistant | HIGH-RISK | Article 6(2), Annex III 4(a) | A provider's tool ranks job applicants. |
| Train the scoring model for the new ranking service | Needs input (`role`) | — | The standalone story omits the hiring purpose. The live panel can read it from the parent epic. |
| Customer support chatbot | Needs input (`role`) | — | The panel asks whether you built the chatbot. "We build it" gives TRANSPARENCY, Article 50(1); "We use an AI built by someone else" gives MINIMAL. |
| Workplace emotion recognition | PROHIBITED | Article 5(1)(f) | The deployer infers employees' emotions from webcam images at work. |
| General-purpose AI model provider | GPAI | Articles 51 and 53 | The provider makes a general-purpose AI model available for other teams to integrate. |
| Internal email spam filter | MINIMAL | Article 4 | The example is a spam filter. The result still lists the AI literacy duty. |
| Rules-only payroll export | Needs input (`ai_system`) | Article 3(1) | The engine asks whether the rule-based script is AI before recording an outcome outside the Act. |

These are observed responses from `POST /api/forge/classify` using FastAPI's `TestClient`. The request contains
only `description`, with the summary and description separated by a blank line, as the sample resolver sends them
to the same classifier. The Teamwork Graph context and Jira writes require an installed site.
