Take this Jira ticket: *"We will use an AI tool that listens to support calls and tells team leads which of our agents sound stressed, so they can step in and help."* It sounds kind. But AI that reads workers' emotions from their voice or face has been banned in the EU since 2 February 2025, with few exceptions, and nothing in the ticket says so.

**[Check that ticket yourself](https://actpath-forge-api.vercel.app/), or [write your own](https://actpath-forge-api.vercel.app/#own) and say who it is about. There is nothing to install.**

## Inspiration

A support manager writes this ticket, not a lawyer. The lawyers do not read every ticket.

The ban is Article 5(1)(f) of the EU AI Act. It has an exception for medical and safety reasons, but the European Commission's guidelines say that general monitoring of stress at work does not qualify. A good intention does not change the answer.

In 2026, [32.5% of EU enterprises with 10 or more employees used AI](https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20261215-2), up from 20.0% the year before. When appliedAI checked [more than 100 company AI systems](https://www.appliedai.de/en/insights/ai-act-risk-classification-of-ai-systems-from-a-practical-perspective) against the draft law in 2023, the risk level of 40% was unclear. The law also reaches companies outside the EU when the AI's output is used there. A banned practice can cost up to EUR 35 million or 7% of worldwide yearly revenue.

## What it does

Open **EU AI Act check** on a Jira work item or a Confluence page. You see the risk level, the article that decides it, the highest fine and the duties for your role, with their dates. The ticket above is "Possibly prohibited", because it says "agents sound stressed". *Route through the AI Act* draws the path from those words to the official sentence of the law.

**A version you can ship.** A "no" does not help a team that has something to build. ActPath tries other designs, runs the law again on each one and shows the ones that work. For this ticket: *Ask people how it went.* The AI sums up an anonymous survey instead of listening to voices, and "Possibly prohibited" becomes "Minimal risk". Choose it, and the route is drawn again: red for the ticket as written, green for the new version. ActPath also shows what does not help. Asking for consent, or calling it a pilot, changes nothing here.

**Context from the work around the ticket.** A story in our demo says "Train the scoring model for the new ranking service." On its own, it is minimal risk, with one duty. Its epic says the model ranks job applicants. ActPath reads the epic, linked items, comments, goals, pull requests and the titles of linked pages through **Teamwork Graph**, with your own permissions. Now the story is high-risk, with 20 duties, and ActPath names the linked item that made the difference.

**The tickets nobody asked about.** *X-ray my backlog* searches the work items you can see, finds AI systems that nobody has checked and puts the most serious at the top. On our demo site it searches more than 48,000 work items and runs the law on the few dozen that could involve AI. Some of the tickets it finds never say "AI".

**Training for the team.** The AI Act has asked companies for AI literacy since 2 February 2025 (Article 4). *Beat the law* is a one-minute quiz with five cases from the Commission's guidelines: guess, then read what the law says.

**From verdict to work.** Each duty can become a Jira sub-task, due on the day it starts to apply. In Confluence, ActPath starts the technical documentation that Annex IV asks for, and marks every point you still have to complete. For an auditor, the register makes a PDF with every checked system, its duties by date and the law behind them. If someone edits a ticket with a saved result, the result is marked as out of date and the new text is checked.

**Agents check, people approve.** The **Rovo agent** and any client of the **Atlassian MCP server** share ten actions and the same legal engine as the panels. They can check, explain, save and plan, but there is no action to approve. A Jira workflow rule can keep items saved as high-risk or prohibited out of Done until someone else has reviewed them: not the reporter, and not the person who saved the result.

## Why not ask a chatbot?

You ask a chatbot when you already have a doubt. Nobody has a doubt about a ticket that sounds kind. A questionnaire has the same problem: it helps once somebody knows that they have to fill it in. ActPath sits in the ticket, starts from the words as they are written and asks a question when a fact is missing. X-ray finds the tickets nobody asked about.

Rules decide, not a language model, so the same text and answers always give the same verdict. I gave 30 AI Act cases, with the facts confirmed, to four general AI models. They nearly always got the risk level right, but the level, the exact provisions and the date together in just 13 to 22. The same model, asked twice, scored 22 and then 14. ActPath gets all 30, but I wrote those cases and built it with them. So this is a check, not a ranking ([method and raw answers](https://github.com/maxprojects08-sys/actpath-forge/blob/main/evaluations/llm_baseline.md)).

## How I built it

- **Forge app**, Node.js and UI Kit. One manifest holds the Jira panel, the Confluence byline, the register, the workflow rule, JQL and CQL properties, the Rovo agent and skill, the MCP server and the Teamwork Graph connector.
- **Legal engine**, Python. Rules and read-only Cypher queries run over a graph of the official text, with 2,938 nodes and 5,350 relationships. The engine checks the path behind every claim again before it answers.
- **Teamwork Graph in both directions.** Four curated queries and one saved Cypher query read the context. The connector can publish a finding back, so that search and Rovo find it.
- **Checks on every pull request**: 89 legal cases, 45 scripted agent conversations and 25 attempts to trick it, from prompt injection to fake approvals. None of the attempts changed a verdict.

The legal engine comes from my own earlier ActPath project, published on 8 December 2026. The Forge app and the API it calls were built for Codegeist from 14 December.

## Challenges I ran into

- **Free text is the hard part.** People describe the same AI in many ways, and ActPath does not catch them all. From the bare text alone it reaches the expected risk level in 256 of 439 test cases from the Commission's own guideline examples. With the facts confirmed, including which listed use or banned practice it is, it reaches 433, and it misses none of the 178 that are prohibited or high-risk. So ActPath shows the words it used, asks for missing facts and leaves the decision to a person.
- **Speed, with the same answers.** A check spent most of its time ranking the text of the law. I rebuilt that step and compared 5,232 complete answers before and after: none changed. On the live service, the median of 72 checks fell from 0.94 to 0.25 seconds.
- **Teamwork Graph is in Preview.** A missing permission gave me an empty list, not an error. So the panel says what it could read and what it could not.

## Accomplishments that I'm proud of

- Someone who has never read the AI Act can see why a ticket is a problem and what to build instead, without leaving Jira.
- Nobody has to take my word for it. You can export the saved checks with their decisions in a signed file, and a page that works offline shows whether anyone changed them.

## What I learned

Context decides: the same sentence can be harmless in one project and high-risk in the next. And people need a next step more than they need a verdict. That is what "Build with context. Ship with confidence." means here.

## What's next for ActPath

- Run the engine inside Forge, so that no text leaves Atlassian. On 16 December, a local build gave the same answer as the backend on all 6,259 test requests.
- Read tickets in Spanish, French, German and Italian as well as it reads English.
- Finish the Atlassian Marketplace release. The [listing](https://marketplace.atlassian.com/apps/2862370031) is submitted for approval.

## Where your data goes

ActPath reads Jira, Confluence and Teamwork Graph with your permissions. Only the workflow rule, the page label in Confluence and the check after an edit run as the app. When you check an item, scan your backlog or ask the agent, ActPath sends the title, the body, up to 6,000 characters of linked work and your answers to one address: the ActPath API in Frankfurt. E-mail addresses, web links and @mentions are masked first. Names written in the text are not masked. The API does not store the text and calls no AI model. Results are saved in Jira, Confluence or Teamwork Graph when someone asks for it.

**See for yourself:** [the manifest](https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/manifest.yml), [the tests on every change](https://github.com/maxprojects08-sys/actpath-forge/actions/workflows/tests.yml), [the main screens](https://github.com/maxprojects08-sys/actpath-forge/tree/main/forge/docs/screenshots), [how the Teamwork Graph changes a verdict](https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/TEAMWORK_GRAPH.md) and [a 60-second check for each bonus prize](https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/docs/BONUS-EVIDENCE.md).

*ActPath is legal information, not legal advice. It cites the article, so that your lawyer can check it.*
