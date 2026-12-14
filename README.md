# ActPath for Jira and Confluence

An Atlassian Forge app that checks AI systems described in Jira work items and Confluence pages against the
EU AI Act (Regulation (EU) 2024/1689). Every verdict, duty, date and article comes from a legal knowledge graph
built from the official text, not from a language model.

- `forge/` is the Forge app: Jira issue panel, Confluence byline panel, Jira "AI Act register" page, Rovo agent,
  `rovo:mcp` tools and a Teamwork Graph connector. Start with [`forge/README.md`](forge/README.md).
- `api/` is the classification API the app calls (`POST /api/forge/classify`), a FastAPI app deployed on Vercel.
- `actpath/` and `data/` are the graph engine and the legal graph it reads.

Prize requirements and where the app meets them: [forge/README.md](forge/README.md#codegeist-2026-prize-requirements).

Legal information, not legal advice.
