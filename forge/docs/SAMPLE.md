# Jira sample work items

"Create sample work items" in the AI Act register makes these work items in a project you pick. Each one carries
the `actpath-sample` label. Running it again finds the earlier ones and only makes what is missing. "Remove the
samples" deletes only work items ActPath made itself, and leaves any that have sub-tasks or were renamed or moved.

Four samples get a saved verdict straight away, so the register has rows. Three wait for you to check them, and one uses
no AI:

| Summary | Saved at once | Offline result | Deciding provision | What the example shows |
| --- | --- | --- | --- | --- |
| Hiring assistant | Yes | HIGH-RISK | Article 6(2), Annex III 4(a) | A provider's tool ranks job applicants. |
| Train the scoring model for the new ranking service | No, it waits for your check | MINIMAL | Article 4 | The standalone story omits the hiring purpose. The live panel reads it from the parent epic, and the verdict becomes HIGH-RISK. |
| Customer support chatbot | No, it needs one answer | Needs input (`role`) | Article 50(1) once answered | "We build it" gives TRANSPARENCY. "We use an AI built by someone else" gives MINIMAL. |
| Help team leads look after support agents | No, it waits for your check | PROHIBITED, shown as "possibly prohibited" | Article 5(1)(f) | A kind idea, but the tool infers employees' emotions at work from their voices. |
| Loan approval scoring | Yes | HIGH-RISK | Article 6(2), Annex III 5(b) | A deployer scores the creditworthiness of loan applicants. Use it to plan the duties as sub-tasks. |
| General-purpose AI model provider | Yes | GPAI | Articles 51 and 53 | The provider makes a general-purpose AI model available for other teams to integrate. |
| Internal email spam filter | Yes | MINIMAL | Article 4 | The example is a spam filter. The result still lists the AI literacy duty. |
| Rules-only payroll export | No, it uses no AI | Needs input (`ai_system`) | Article 3(1) | The panel says that no AI system is described. "Check anyway" asks whether the script is AI. |

These are observed responses from `POST /api/forge/classify` using FastAPI's `TestClient`. The request contains
only `description`, with the summary and description separated by a blank line, as the sample resolver sends them
to the same classifier. The Teamwork Graph context and Jira writes require an installed site.
