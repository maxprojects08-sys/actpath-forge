# ActPath for Jira and Confluence

An Atlassian Forge app that checks AI systems described in Jira work items and Confluence pages against the
EU AI Act (Regulation (EU) 2024/1689). Every verdict, duty, date and article comes from a rule engine and a legal knowledge graph
built from the official text, not from a language model.

Legal information, not legal advice.

Prize requirements and where the app meets them: [forge/README.md](forge/README.md#codegeist-2026-prize-requirements). To see each bonus prize live in a minute: [forge/docs/BONUS-EVIDENCE.md](forge/docs/BONUS-EVIDENCE.md).

## Where to look

| Path | What it is | Built for Codegeist? |
| --- | --- | --- |
| [`forge/`](forge/README.md) | The Forge app: Jira issue panel, Confluence byline panel, AI Act register pages, Rovo agent, `rovo:mcp` tools and a Teamwork Graph connector | Yes |
| `forge/TEAMWORK_GRAPH.md` | How the app reads from and writes to Teamwork Graph, with the live checks | Yes |
| `forge/docs/` | [`BONUS-EVIDENCE.md`](forge/docs/BONUS-EVIDENCE.md) (each bonus prize and a 60-second check), [`ARCHITECTURE.md`](forge/docs/ARCHITECTURE.md) (what runs where, EU region, what leaves Atlassian, what is stored), `PRIVACY.md`, `SECURITY.md` | Yes |
| `api/` | The classification API the app calls (`POST /api/forge/classify`), FastAPI on Vercel, region fra1 | `api/forge.py` and the request guard `api/guard.py`, yes |
| `actpath/`, `data/` | The screening engine and the legal graph it reads (`data/ai_act.rl`) | No, reused (intake fixes found by the Forge evaluation, yes) |
| `scripts/`, `evaluations/`, `tests/` | Graph build and validation scripts, measured evaluation results, engine tests | No, reused (the API reads `evaluations/*.md`) |

## What was built during the contest

The Codegeist 2026 submission period runs from 27 October 2026 (9:00 PT) to 22 December 2026 (12:00 PT). The
rules accept projects that existed before it if they were updated or rebuilt on Forge after it started.

- **Built for Codegeist (December 2026):** everything in `forge/` (manifest, panels, register pages, Rovo agent
  and actions, MCP tools, Teamwork Graph read and write paths, their tests and docs), the compact classify
  endpoint `api/forge.py`, the request guard `api/guard.py`, and the intake fixes the Forge evaluation found.
  This repository's history starts on 14 December 2026 with the Forge app.
- **Reused:** the screening engine, the legal graph and the evaluation reports come from ActPath, first
  published on 8 December 2026, which is also inside the submission period. The Forge app is its first
  Atlassian integration.

## Run the checks

```bash
make forge-test   # Forge app: unit and render tests plus the UI Kit type check (Node 22)
make setup && make test   # engine and API tests (Python 3.11)
make judge        # read-only smoke of the legal graph: store hash, layer counts, three timed queries
node forge/scripts/healthcheck.mjs   # the deployed backend: health, region, one classification, latency
```

CI (`.github/workflows/tests.yml`) runs the Forge tests, the UI type check, a 34-conversation agent evaluation and a
53-case legal audit, a 25-attack prompt-injection suite against a local copy of the API, the graph integrity check, ruff and the Python suite on every pull request.

## Deploy your own copy

See [`forge/README.md`](forge/README.md) (install) and [`forge/RUNBOOK.md`](forge/RUNBOOK.md) (deploy and
operations). `make forge-deploy` runs tests, deploys, installs on `FORGE_SITE` and smoke-tests the backend.

## Known limits and roadmap

What ActPath does not do yet, stated plainly:

- **It screens. It does not certify.** It gives legal information with the exact article, not legal advice, and
  it is no substitute for a conformity assessment.
- **The law as of 27 July 2026.** That includes the 2026 Digital Omnibus date changes. It does not include national
  implementing law, harmonised standards or guidance published later.
- **English text.** The matcher reads English. In other languages the panel warns that facts may be missed, and
  the Rovo agent translates chat descriptions first. For a work item or page in another language the panel asks
  for an English summary instead of showing a verdict, and the agent re-checks a translation.
- **It asks when the text is thin.** The answer is only as complete as the work item. Teamwork Graph context
  (epic, comments, linked pages) fills many gaps, and when a decisive fact is still missing ActPath asks instead
  of guessing. Each graph source gets 4 seconds and one retry, within 8 seconds for all of them; a source that
  still does not answer is left out, so a slow graph can mean one extra question (for example your role) that
  "Check again" usually removes.
- **One step leaves Atlassian.** Classification runs on an EU-hosted backend (Vercel, Frankfurt), so the app is
  not "Runs on Atlassian" eligible. The backend stores nothing (see [ARCHITECTURE.md](forge/docs/ARCHITECTURE.md)).
- **Preview platform features.** Teamwork Graph and Rovo MCP are in Preview. Publishing findings needs an org
  admin to connect the connector once, and findings are visible workspace-wide, so only project admins can
  publish.

Next:

1. Move the rule engine and legal graph into Forge functions, so no data leaves Atlassian and the app qualifies
   for Runs on Atlassian.
2. Read Spanish, French, German and Italian work items directly.
3. Re-check saved results automatically when the law or the graph changes, and flag work items whose next
   deadline is near.
4. Add harmonised standards and Commission guidelines to the graph as they are published, each with its source.

## License

MIT, see [LICENSE](LICENSE).
