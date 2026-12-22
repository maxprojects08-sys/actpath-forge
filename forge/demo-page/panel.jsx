import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useClassification } from '../src/frontend/components/useClassification.js';
import { useShownView } from '../src/frontend/components/useShownView.js';
import { ClassificationView } from '../src/frontend/components/ResultView.jsx';
import { MISSING_USE } from '../src/frontend/components/MissingUse.jsx';
import { formatDate, leadTrigger, mergeAnswers, requestPayload, viewState } from '../src/frontend/components/model.js';
import { Fold, More, Opener } from './more.jsx';
import { invoke as runResolver } from './stand-ins/forge-bridge.js';
import { saved } from './saved.js';
import { replay, sourceOf } from './service.js';
import { openTicket } from './ticket-store.js';

/** What the page says about an answer that is not live. */
export const RECORDED = `Recorded on ${formatDate(saved.on)}.`;
/** What the stand offers instead of the whole panel: the answers to its question, or the only button of a panel without a verdict. */
const OFFERED = ['question', 'not-ai', 'error', 'no-verdict', 'empty'].map((state) => `[data-testid="actpath-${state}"] button`).join();
/** How long the last answer stays on screen, faded, before the panel shows that it is still waiting for the next one. */
const FADED_MS = 2500;

/**
 * The app's Jira panel in a frame like the one Jira draws around it. A new `check` starts a new check of `text`.
 * `folded`: ActPath found nothing yet, so what applies then is behind a button.
 * `recorded` is the reply to show while the first check runs, and `reply` gets a way to press a button of the open question. `onStatus` hears how the answer on screen came about.
 */
export function Panel({ check, ticketKey, text, recorded, reply, folded = false, onAnswer, onStatus }) {
  const picture = useRef(null);
  const inside = useId();
  // The check that the visitor opened the panel of. The next one starts closed again.
  const [opened, setOpened] = useState(null);
  const open = !folded || opened === check;
  return (
    <section className="panel" aria-label="The app’s own panel" data-folded={folded ? '' : undefined}>
      {folded
        ? <h2><Opener open={open} inside={inside} onToggle={() => setOpened(open ? null : check)}>What applies if nothing else is added</Opener></h2>
        : <header><h2>What the law asks of you</h2><p className="note">Drawn by the app’s own Jira panel.</p></header>}
      {/* The fold is there for every answer, so the panel in it stays the same one when the page learns that nothing was found. */}
      <Fold id={inside} className="panel-body" open={open}>
        <Answer key={check} ticketKey={ticketKey} text={text} recorded={recorded} picture={picture} reply={reply} onAnswer={onAnswer} onStatus={onStatus} />
      </Fold>
    </section>
  );
}

function Answer({ ticketKey, text, recorded: first, picture, reply, onAnswer, onStatus }) {
  const box = useRef(null);
  const checks = useRef(0);
  const [recorded, setRecorded] = useState(first);
  // The answer before this one, as it was drawn. It is only a picture: nothing in it runs or can be pressed. `picture`
  // takes it from the check that is on screen, which is still the last one while this one is being drawn for the first time.
  const [faded, setFaded] = useState(() => picture.current?.() ?? null);
  useEffect(() => { picture.current = () => (box.current ? { html: box.current.innerHTML, decided: box.current.dataset.decided } : null); }, [picture]);
  useEffect(() => { reply.current = (i) => box.current?.querySelectorAll(OFFERED)[i]?.click(); }, [reply]);
  const run = useCallback((key, payload) => {
    // The panel reads its work item by key, so the ticket on screen is opened just before.
    openTicket({ key: ticketKey, ...text });
    return runResolver(key, payload);
  }, [ticketKey, text]);
  const invoke = useCallback(async (key, payload = {}) => {
    if (key !== 'classifyIssue' || payload.asOf) return run(key, payload);
    // A second check comes from the visitor: an answered question, or "Check again".
    if (++checks.current > 1) { setRecorded(null); setFaded(picture.current()); }
    const known = await replay(text, () => run(key, payload));
    if (sourceOf(known?.request)?.kind === 'live') return known;
    setRecorded(known);
    const reply = await run(key, { ...payload, fresh: true, graphSnapshot: known?.graph?.snapshot ?? payload.graphSnapshot });
    // A live answer that says the same takes the place of the recorded one without drawing anything again.
    return known && JSON.stringify(reply.result) === JSON.stringify(known.result) ? { ...reply, result: known.result } : reply;
  }, [run, text, picture]);
  const live = useShownView(useClassification('classifyIssue', { invoke, warmUp: false }));
  const early = live.loading ? recorded : null;
  const state = early ? { ...live, view: viewState(early), response: early, loading: false } : live;
  const { view, response, answers } = state;
  const fading = Boolean(faded) && state.loading;
  // An answer that takes the place of a faded one comes out of it, and does not arrive as on a new screen.
  const returned = useRef(false);
  if (fading) returned.current = true;

  useEffect(() => {
    if (!fading) return undefined;
    const timer = setTimeout(() => setFaded(null), FADED_MS);
    return () => clearTimeout(timer);
  }, [fading]);
  useEffect(() => { if (view.kind !== 'loading' && view.kind !== 'idle') onAnswer(view, answers); }, [view.kind, response]);
  useEffect(() => { onStatus(early && !saved.replyTo(text) ? howAnswered(early) : early || (live.loading && checks.current < 2 && saved.replyTo(text)) ? `${RECORDED} Checking live…` : live.loading ? 'Checking…' : howAnswered(live.response)); }, [early, live.loading, live.response]);
  // While the visitor reads a question, the service is asked about each answer to it, so that the next verdict is there at
  // once. The answers to the examples are recorded and need no head start.
  useEffect(() => {
    if (live.loading || view.kind !== 'question' || saved.replyTo(text)) return undefined;
    let over = false;
    (async () => {
      for (const option of view.result.question.options ?? []) {
        if (!over) await run('classifyIssue', { ...requestPayload(mergeAnswers(answers, option)), graphSnapshot: response.graph?.snapshot });
      }
    })();
    return () => { over = true; };
  }, [live.loading, live.response]);

  // The app's panel keeps the questions and the chosen options to itself. The steps to the verdict name them.
  const [history, setHistory] = useState([]);
  const answer = (option) => {
    const { id, question } = view.result?.question ?? MISSING_USE;
    setHistory((all) => [...all.filter((one) => one.id !== id), { id, question, option }]);
    return live.answer(option);
  };
  const startOver = () => { setHistory([]); return live.startOver(); };

  if (fading) return <div className="answer" data-faded="" data-decided={faded.decided} inert="" dangerouslySetInnerHTML={{ __html: faded.html }} />;
  // "Check again" is for a text that changed, and here every change is a new check. It stays for an answer that is not live.
  const retry = view.kind === 'result' && sourceOf(response?.request)?.kind !== 'silent' ? undefined : state.retry;
  // First the verdict and its duties. The rest is behind buttons, also what the app has in its second tab (`page.css` hides
  // the tabs). Saving and planning need the installed app.
  // The page has said the deciding words and their article already, so `page.css` leaves the panel's line about them out.
  return (
    <div className="answer" ref={box} data-returned={returned.current ? '' : undefined} data-decided={leadTrigger(view.result?.verdict) ? '' : undefined}>
      <ClassificationView
        state={{ ...state, answer, startOver, retry }}
        kind="issue"
        todo={view.kind === 'result' ? <More key={JSON.stringify([answers, response.graph?.snapshot])} state={state} history={history} invoke={invoke} /> : null}
      />
    </div>
  );
}

/** How the answer on screen came about: how long the service took, or that it did not reply. */
/** Says how the answer on screen came about, or null when there is nothing to say. */
export function howAnswered(response) {
  const { kind, ms } = sourceOf(response?.request) ?? {};
  if (kind === 'live') return `Answered live in ${Math.max(ms / 1000, 0.1).toFixed(1)} s`;
  return kind === 'silent' ? `${RECORDED} The service did not reply.` : null;
}
