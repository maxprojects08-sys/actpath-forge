# The page where anyone can try the panel

<https://actpath-forge-api.vercel.app/> shows the app's Jira panel in a normal web page: pick or write a ticket and get
the verdict, the article, the words behind it, the duties with their dates, and the question ActPath asks when a fact is
missing. Nothing to install, no sign-in.

It is a preview of one panel. Saving, the register, Teamwork Graph, Rovo and MCP need the installed app.

## What is real

The page is not a copy of the panel. It bundles the app's own code and swaps only what exists inside Jira:

| Part | On the page |
| --- | --- |
| Panel (`src/frontend`), resolvers (`src/index.js`), request building, "no AI described" check, error messages | The app's own files, unchanged |
| Verdicts, duties, dates and quotes | Live from `POST /api/forge/classify` on the same address |
| `@forge/react` | Atlassian's open source Atlaskit components, which UI Kit draws with (`ui/forge-react.jsx`) |
| `@forge/api`, `@forge/bridge`, `@forge/kvs`, `@forge/resolver`, `@forge/teamwork-graph` | Small stand-ins in `stand-ins/`: one work item in memory, no storage, nothing linked |
| The first answer you see | Drawn into `index.html` at build time from `saved-answers.json`, then asked again live |

If the service does not reply, an example shows its saved answer and the panel says so. A typed ticket never gets a saved
answer.

## What happens to typed text

It goes to `/api/forge/classify`, which runs in Frankfurt, does not store or log it and calls no AI model
([PRIVACY.md](../docs/PRIVACY.md)). The page keeps nothing: no cookies, no browser storage, no analytics, no other address.
Its Content-Security-Policy allows only its own.

## Change it

Vercel serves the repository root as plain files and runs no build, so the built files are committed: `index.html` and
`demo/`. Never edit those by hand. From `forge/`, after `npm ci`:

```bash
node demo-page/record.mjs          # asks the live service, checks every example, saves the answers
npm run build:demo-page            # writes ../index.html and ../demo/
npm run test:demo-page             # the built page in a browser
node demo-page/serve.mjs 4173 https://actpath-forge-api.vercel.app   # look at it on http://localhost:4173
```

Build again after a change to the panel, or the page keeps showing the old one. Record again after a change to the engine;
`record.mjs` stops if an example no longer gets the answer that `tickets.js` expects. Then deploy the backend
([RUNBOOK.md](../RUNBOOK.md#vercel-backend-deploys-manual-in-batches)).
