# The page where anyone can try the panel

<https://actpath-forge-api.vercel.app/> shows the app's Jira panel in a normal web page: pick or write a ticket and get
the verdict, the article, the words behind it, the duties with their dates, and the question ActPath asks when a fact is
missing. Nothing to install, no sign-in. Two features of the register are there too: "X-ray my backlog", on an example
backlog of 48 work items, and the quiz "Beat the law".

It is a preview. Saving, the register, reading your own work items and what is linked to them through Teamwork Graph, Rovo
and MCP need the installed app.

Every example has its own address: [`#mood`](https://actpath-forge-api.vercel.app/#mood),
[`#epic`](https://actpath-forge-api.vercel.app/#epic) and so on, by its `id` in `tickets.js`. `#own` opens the form,
[`#xray`](https://actpath-forge-api.vercel.app/#xray) the X-ray and `#quiz` the quiz. A work item of the example backlog
opens by its key, as in `#HR-83`.

## What is real

The page is not a copy of the panel. It bundles the app's own code and swaps only what exists inside Jira:

| Part | On the page |
| --- | --- |
| Panel, X-ray and quiz (`src/frontend`), resolvers (`src/index.js`), request building, "no AI described" check, error messages | The app's own files, unchanged |
| Verdicts, duties, dates and quotes | Live from `POST /api/forge/classify` on the same address |
| `@forge/react` | Atlassian's open source Atlaskit components, which UI Kit draws with (`ui/forge-react.jsx`) |
| `@forge/api`, `@forge/bridge`, `@forge/kvs`, `@forge/resolver`, `@forge/teamwork-graph` | Small stand-ins in `stand-ins/`: one work item in memory, nothing stored |
| The backlog of the X-ray | Example data, 48 work items in `backlog.js`. The app's own code decides which ones to check, and every verdict is live |
| Linked work, in the example `#epic` | Example data. The ticket says nothing about hiring; its epic does. The stand-in returns that epic in the shape of a Teamwork Graph answer, and the app's own code reads it, screens the ticket with and without it, and shows what it changed |
| The first answer you see | Drawn into `index.html` at build time from `saved-answers.json`, then asked again live |

If the service does not reply, an example shows its saved answer and the panel says so. A typed ticket and the X-ray never
get a saved answer.

## What happens to typed text

It goes to `/api/forge/classify`, which runs in Frankfurt, does not store or log it and calls no AI model
([PRIVACY.md](../docs/PRIVACY.md)). The page keeps nothing: no cookies, no browser storage, no analytics, no other address.
Its Content-Security-Policy allows only its own.

## Change it

Vercel serves the repository root as plain files and runs no build, so the built files are committed: `index.html` and
`demo/`. Never edit those by hand. From `forge/`, after `npm ci`:

```bash
node demo-page/record.mjs          # asks the live service, checks the examples and the backlog, saves the examples' answers
npm run build:demo-page            # writes ../index.html and ../demo/
npm run test:demo-page             # the built page in a browser
node demo-page/serve.mjs 4173 https://actpath-forge-api.vercel.app   # look at it on http://localhost:4173
```

Build again after a change to the panel, or the page keeps showing the old one. Record again after a change to the engine;
`record.mjs` stops if a text no longer gets the answer that `tickets.js` or `backlog.js` expects. Then deploy the backend
([RUNBOOK.md](../RUNBOOK.md#vercel-backend-deploys-manual-in-batches)).
