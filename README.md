# ActPath for Jira and Confluence

An Atlassian Forge app that checks AI systems described in Jira work items and Confluence pages against the
EU AI Act (Regulation (EU) 2024/1689). Every verdict, duty, date and article comes from a legal knowledge graph
built from the official text, not from a language model.

Legal information, not legal advice.

Prize requirements and where the app meets them: [forge/README.md](forge/README.md#codegeist-2026-prize-requirements).

## Where to look

| Path | What it is | Built for Codegeist? |
| --- | --- | --- |
| [`forge/`](forge/README.md) | The Forge app: Jira issue panel, Confluence byline panel, AI Act register pages, Rovo agent, `rovo:mcp` tools and a Teamwork Graph connector | Yes |
| `forge/TEAMWORK_GRAPH.md` | How the app reads from and writes to Teamwork Graph, with the live checks | Yes |
| `forge/docs/` | [`ARCHITECTURE.md`](forge/docs/ARCHITECTURE.md) (what runs where, EU region, what leaves Atlassian, what is stored), `PRIVACY.md`, `SECURITY.md` | Yes |
| `api/` | The classification API the app calls (`POST /api/forge/classify`), FastAPI on Vercel, region fra1 | The `/api/forge/*` endpoints, yes |
| `actpath/`, `data/` | The graph engine and the legal graph it reads (`data/ai_act.rl`) | No, reused |
| `scripts/`, `submission/`, `tests/` | Graph build and validation scripts, measured evaluation results, engine tests | No, reused (the API reads `submission/*.md`) |
| `app.py`, `actpath/ui/`, `run.sh`, `setup.sh` | The engine's original local Streamlit workbench. Not used by the Forge app | No, reused |
| `skills/actpath/` | Agent skill for the engine's own MCP server. The Forge app's skill is `forge/skills/` | No, reused |

## Run the checks

```bash
make forge-test   # Forge app: unit and render tests plus the UI Kit type check (Node 22)
make test         # engine and API tests (Python 3.11, pip install -r requirements.txt -r requirements-api.txt)
make judge        # read-only smoke of the legal graph: store hash, layer counts, three timed queries
node forge/scripts/healthcheck.mjs   # the deployed backend: health, region, one classification, latency
```

CI (`.github/workflows/tests.yml`) runs the Forge tests, the UI type check, a 15-conversation evaluation against
a local copy of the API, the graph integrity check, ruff and the Python suite on every pull request.

## Deploy your own copy

See [`forge/README.md`](forge/README.md) (install) and [`forge/RUNBOOK.md`](forge/RUNBOOK.md) (deploy and
operations). `make forge-deploy` runs tests, deploys, installs on `FORGE_SITE` and smoke-tests the backend.
