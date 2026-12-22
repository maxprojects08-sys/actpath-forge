# The page where anyone can try the panel

<https://actpath-forge-api.vercel.app/> shows the app's Jira panel in a normal web page: pick or write a ticket and get
the verdict, the article, the words behind it, the duties with their dates, and the question ActPath asks when a fact is
missing. Nothing to install, no sign-in. The first screen holds one ticket, its sign, the verdict with its reason and two
buttons; everything else opens when a visitor asks for it. Two features of the register are there too: "X-ray my backlog", on an example
backlog of 48 tickets, and the quiz "Beat the law".

It is a preview. Saving, the register, reading your own tickets and the work linked to them through Teamwork Graph, Rovo
and MCP need the installed app.

Every example has its own address: [`#mood`](https://actpath-forge-api.vercel.app/#mood),
[`#epic`](https://actpath-forge-api.vercel.app/#epic) and so on, by its `id` in `tickets.js`. `#own` opens the form,
[`#xray`](https://actpath-forge-api.vercel.app/#xray) the X-ray and `#quiz` the quiz. A ticket of the example backlog opens
by its key, as in `#HR-83`.

## What is real

The page is not a copy of the panel. It bundles the app's own code and swaps only what exists inside Jira:

| Part | On the page |
| --- | --- |
| Panel, X-ray and quiz (`src/frontend`), resolvers (`src/index.js`), request building, "no AI described" check, error messages | The app's own files, unchanged |
| Verdicts, duties, dates and quotes | Live from `POST /api/forge/classify` on the same address |
| `@forge/react` | Atlassian's open source Atlaskit components, which UI Kit draws with (`ui/forge-react.jsx`) |
| `@forge/api`, `@forge/bridge`, `@forge/kvs`, `@forge/resolver`, `@forge/teamwork-graph` | Small stand-ins in `stand-ins/`: one ticket in memory, nothing stored. The bridge says "This page could not reach the ActPath service" where the app names Forge |
| The backlog of the X-ray | Example data, 48 tickets in `backlog.js`. The app's own code decides which ones to check, and every verdict is live |
| Linked work, in the example `#epic` | Example data. The ticket says nothing about hiring; its epic does. The stand-in returns that epic in the shape of a Teamwork Graph answer, and the app's own code reads it, screens the ticket with and without it, and shows what it changed |
| The answer to an example, in the first moment | Recorded in `saved-answers.json`, see below |

## Answers at once

An example's answer is on screen with the click: it is the recorded one, and the page says so ("Recorded on 22 Dec 2026.
Checking live…"). At the same time the service is asked, and its answer takes the place of the recorded one ("Answered live
in 0.4 s"). If the service does not reply, the recorded answer stays and the page says that too. The first ticket is even
drawn into `index.html`, so it needs no script.

A typed ticket and the X-ray never get a recorded answer. When a typed ticket gets a question, the page asks the service
about each possible reply while the visitor reads, so the next verdict is live and still there with the click.

## The signs

Every ticket wears a sign, and the page takes the colour of the verdict. Shapes and colours are those of the EU's safety
signs at work (Directive 92/58/EEC, Annex II): a red ring with a diagonal line forbids, a yellow triangle warns, a blue disc
says what you must do, a green square shows the safe way. A white disc with a dashed edge is ours: not decided yet. The
signs are not official, and the page says so.

`signs.jsx` holds the shapes and which picture belongs to which provision; `pictures.jsx` holds the pictures, drawn for this
page on a grid of 64 by 64; `tab-icon.js` shows the sign in the browser tab. The page speaks in Sofia Sans, whose capital I
has bars, so "AI" cannot be read as "Al"; the ticket and the panel keep Atlassian's typeface.

## What happens to typed text

It goes to `/api/forge/classify`, which runs in Frankfurt, does not store or log it and calls no AI model
([PRIVACY.md](../docs/PRIVACY.md)). The page keeps nothing: no cookies, no browser storage, no analytics, no other address.
Its Content-Security-Policy allows only its own. Browsers remember the titles of tabs, so the page's holds no typed words.

## Keyboard and screen readers

A screen reader hears each new answer once (`Announcer` in `page.jsx`). When a button goes away after a press, as many of the
app's do, the keyboard and the window go to what comes next (`kept-focus.js`).

"See the full answer" brings the app's panel in beside the ticket, or under it on a small screen, and the keyboard to its
heading. "Close", Escape and the browser's Back button lead back to that button (`sheet.js`). The panel begins with the verdict
and the duties; its other features are built when their buttons are pressed (`more.jsx`).

## Change it

Vercel serves the repository root as plain files and runs no build, so the built files are committed: `index.html` and
`demo/`. Never edit those by hand. From `forge/`, after `npm ci`:

```bash
node demo-page/record.mjs          # asks the live service, checks every example and the backlog, saves the examples' answers
npm run build:demo-page            # writes ../index.html and ../demo/
npm run test:demo-page             # the built page in a browser
node demo-page/share.mjs           # draws share.png, the picture beside a shared link, from the page's own signs; then build again
node demo-page/serve.mjs 4173 https://actpath-forge-api.vercel.app   # look at it on http://localhost:4173
```

Build again after a change to the panel, or the page keeps showing the old one. Record again after a change to the engine;
`record.mjs` stops if a text no longer gets the answer that `tickets.js` or `backlog.js` expects. Then deploy the backend
([RUNBOOK.md](../RUNBOOK.md#vercel-backend-deploys-manual-in-batches)).
