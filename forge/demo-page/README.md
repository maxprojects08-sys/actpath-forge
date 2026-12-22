# The page where anyone can try ActPath

<https://actpath-forge-api.vercel.app/> is a normal website with one question: "Is your AI legal in the EU?" A visitor describes
an AI in a box, as they would in a Jira ticket, presses "Check this ticket" and gets the answer: the verdict, the words that
decide, the duties with their dates and the articles. Nothing to install, no sign-in.

It is a preview. Saving, the register, reading your own tickets and the work linked to them through Teamwork Graph, Rovo and
MCP need the installed app.

## The screens

One screen follows the other, and each has an address, so Back, Forward and a shared link work as on any website.

| Screen | Address | What it shows |
| --- | --- | --- |
| The box (`home.jsx`) | `/` and `#own` | The question, the box with its button, a few examples that only fill the box, and the four possible answers |
| A question (`verdict.jsx`) | that of the ticket | When a fact is missing, for example who builds the AI. The answers press the buttons of the app's own panel. A text without an AI, or one that got no answer, has a screen like this one too |
| The answer (`verdict.jsx`, `ticket.jsx`, `panel.jsx`) | `#answer`, or that of a ticket | A light band with the sign, the verdict and the reason, then the ticket with the deciding words marked, then the app's panel. Its other features are closed until someone opens them (`more.jsx`) |
| Backlog X-ray (`xray.jsx`) | `#xray` | "X-ray my backlog" from the app's register, on an example backlog of 48 tickets: first what it found, the worst on top, and the ordinary tickets on request. The same result also opens in the app's own card |
| Quiz (`quiz.jsx`) | `#quiz` | The app's quiz "Beat the law", one case per screen |

Every example has its own address, by its `id` in `tickets.js`: [`#mood`](https://actpath-forge-api.vercel.app/#mood), `#epic`,
`#assign`, `#trick`, `#loan`, `#chatbot` and `#summary`. A ticket of the example backlog opens by its key, as in `#HR-83`, and so
do the two epics, `#DEMO-20` and `#DEMO-21`. `#answer` belongs to the visitor's own text. That text is only kept in the tab, so
in another tab this address opens the box.

`page.jsx` decides which screen is on, and `page.css` holds the look: colours, letters, spaces. How things move is in `motion.css`
(shared times and curves) and in one style file for each part: `home.css`, `steps.css` (questions and the change of screen),
`result.css`, `showcase.css` and `screens.css` (X-ray and quiz). Between two screens the box travels and becomes the ticket
(`moves.js`, with the browser's view transitions; without them the next screen simply comes in). All of it answers to something
the visitor does or happens once, and none of it moves for a visitor whose device asks for less motion.

## What is real

The page is not a copy of the panel. It bundles the app's own code and swaps only what exists inside Jira:

| Part | On the page |
| --- | --- |
| Panel (`src/frontend`), resolvers (`src/index.js`), request building, "no AI described" check, error messages | The app's own files, unchanged |
| X-ray and quiz | The app's own search, checks, sentences, cases and score (`src/xray`, `src/quiz`, `src/frontend/features`), unchanged. The page draws them larger, with its own signs |
| Verdicts, duties, dates and quotes | Live from `POST /api/forge/classify` on the same address |
| `@forge/react` | Atlassian's open source Atlaskit components, which UI Kit draws with (`ui/forge-react.jsx`) |
| `@forge/api`, `@forge/bridge`, `@forge/kvs`, `@forge/resolver`, `@forge/teamwork-graph` | Small stand-ins in `stand-ins/`: one ticket in memory, nothing stored |
| The backlog of the X-ray | Example data in `backlog.js`. The app's own code decides which tickets to check, and every verdict is live |
| Linked work, in the example `#epic` | Example data. The ticket says nothing about hiring; its epic does. The stand-in returns that epic in the shape of a Teamwork Graph answer, and the app's own code does the rest |
| The answer to an example, in the first moment | Recorded in `saved-answers.json`, see below |

## Recorded and live answers

The answer to an example is on screen with the click. It is the recorded one, and the page says so: "Recorded on 22 Dec 2026.
Checking live…". At the same time the service is asked, and its answer takes the place of the recorded one: "Answered live in
0.4 s". If the service does not reply, the recorded answer stays and the page says that too.

When the page opens, it asks the service for `/api/health`, without a word of the visitor in it. After a quiet hour the service
is asleep, and this wakes it while the visitor still reads and types.

A visitor's own text and the X-ray never get a recorded answer. When such a text gets a question, the page asks the service about
each possible reply while the visitor reads, so the next verdict is live and still there with the click.

## What happens to typed text

It goes to `/api/forge/classify`, which runs in Frankfurt, does not store or log it and calls no AI model
([PRIVACY.md](../docs/PRIVACY.md)). The page keeps nothing: no cookies, no browser storage, no analytics, no other address. Its
Content-Security-Policy allows only its own. Browsers remember the titles of tabs, so the page's title holds no typed words.

## The signs

Each verdict has a sign in the shape and colour of the EU's safety signs at work (Directive 92/58/EEC, Annex II): a red ring with
a diagonal line forbids, a yellow triangle warns, a blue disc says what you must do, a green square shows the safe way. They are
not official, and the page says so. `signs.jsx` holds the shapes and which picture belongs to which provision, `pictures.jsx` the
pictures, and `tab-icon.js` puts the sign into the browser tab.

## Build, record, test

Vercel serves the repository root as plain files and runs no build, so the built files are committed: `index.html`, `404.html` (for
a wrong address) and `demo/`.
Never edit those by hand. From `forge/`, after `npm ci`:

```bash
npm run build:demo-page            # writes ../index.html and ../demo/
node demo-page/serve.mjs 4173 https://actpath-forge-api.vercel.app   # look at it on http://localhost:4173
npm run test:demo-page             # the built page in a browser, with the saved answers in place of the service
node --test test/demo-page.test.js # what needs no browser: texts, saved answers, licences, the Content-Security-Policy
node demo-page/record.mjs          # asks the live service, checks every example and the backlog, saves the examples' answers
node demo-page/record.mjs --check  # the same without saving
node demo-page/share.mjs           # draws share.png, the picture beside a shared link; then build again
```

Build again after a change to the panel, or the page keeps showing the old one. Record again after a change to the engine or to an
example; `record.mjs` stops if a text no longer gets the answer that `tickets.js` or `backlog.js` expects. Then deploy the backend
([RUNBOOK.md](../RUNBOOK.md#vercel-backend-deploys-manual-in-batches)).

There is one test file for each part of the page, and `test/whole-page.spec.js` for what holds on every screen: WCAG 2.2 AA (axe),
the keyboard, touch targets, high contrast, no movement for those who ask for none, windows from 320 to 1920 px, the page's own
typeface, and no request to another address.
