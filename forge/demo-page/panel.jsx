import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useClassification } from '../src/frontend/components/useClassification.js';
import { IssueClassification } from '../src/frontend/components/VerdictTrace.jsx';
import { DateWhatIf } from '../src/frontend/components/DateWhatIf.jsx';
import { formatDate, viewState } from '../src/frontend/components/model.js';
import { IssueFeatures } from '../src/frontend/features/IssueFeatures.jsx';
import { invoke as runResolver } from './stand-ins/forge-bridge.js';
import { serviceIsSilent, sourceOf } from './service.js';
import { openTicket } from './ticket-store.js';

/** How long the last answer stays on screen, faded, before the panel shows that it is still waiting for the next one. */
const FADED_MS = 2500;

/**
 * The app's Jira panel in a frame like the one Jira draws around it. A new `check` starts a new check of `text`; without
 * a text there is nothing to answer yet. `saved` is an answer to show while the first check runs.
 */
export function Panel({ check, ticketKey, text, editing, saved, onAnswer }) {
  const heading = useRef(null);
  const picture = useRef(null);
  const [status, setStatus] = useState(null);
  return (
    <div className="panel">
      <header>
        <img src="/forge/static/icons/actpath.svg" alt="" width="20" height="20" />
        <h2 ref={heading} tabIndex="-1">EU AI Act check</h2>
        <p className="status">{text ? (editing ? 'Answer to the last text you checked' : status) : null}</p>
      </header>
      <div className="panel-body">
        {text
          ? <Answer key={check} ticketKey={ticketKey} text={text} saved={saved} picture={picture} onAnswer={onAnswer} onStatus={setStatus} heading={heading} />
          : <p className="waiting">The answer appears here when you check your ticket.</p>}
      </div>
    </div>
  );
}

function Answer({ ticketKey, text, saved, picture, onAnswer, onStatus, heading }) {
  const box = useRef(null);
  const checks = useRef(0);
  const [first, setFirst] = useState(saved);
  // The answer before this one, as it was drawn. It is only a picture: nothing in it runs or can be pressed. `picture`
  // takes it from the check that is on screen, which is still the last one while this one is being drawn for the first time.
  const [faded, setFaded] = useState(() => picture.current?.() ?? null);
  useEffect(() => { picture.current = () => box.current?.innerHTML ?? null; }, [picture]);
  const invoke = useCallback((key, payload = {}) => {
    // A second check comes from the visitor: an answered question, or "Check again".
    if (key === 'classifyIssue' && !payload.asOf && ++checks.current > 1) { setFirst(null); setFaded(picture.current()); }
    // The panel reads its work item by key, so the ticket on screen is opened just before.
    openTicket({ key: ticketKey, ...text });
    return runResolver(key, serviceIsSilent() ? { ...payload, fresh: true } : payload);
  }, [ticketKey, text, picture]);
  const live = useClassification('classifyIssue', { invoke, warmUp: false });
  const state = first && live.loading ? { ...live, view: viewState(first), response: first, loading: false } : { ...live, view: inWebWords(live.view) };
  const { view, response, answers } = state;
  const fading = Boolean(faded) && state.loading;

  useEffect(() => {
    if (!fading) return undefined;
    const timer = setTimeout(() => setFaded(null), FADED_MS);
    return () => clearTimeout(timer);
  }, [fading]);
  useEffect(() => { if (view.kind !== 'loading' && view.kind !== 'idle') onAnswer(view); }, [view.kind, response]);
  useEffect(() => { onStatus(fading ? 'Checking…' : live.loading ? null : howAnswered(live.response)); }, [fading, live.loading, live.response]);
  // Answering a question takes its buttons away. Keep the keyboard in the panel instead of at the top of the page.
  const inside = useRef(false);
  useEffect(() => { if (inside.current && document.activeElement === document.body) heading.current?.focus({ preventScroll: true }); }, [view.kind]);

  if (fading) return <div className="answer" data-faded="" inert="" dangerouslySetInnerHTML={{ __html: faded }} />;
  const graphSnapshot = response?.graph?.snapshot;
  return (
    <div className="answer" ref={box} onFocus={() => { inside.current = true; }} onBlur={(event) => { if (event.relatedTarget) inside.current = false; }}>
      <IssueClassification state={state} extraActions={null} features={({ result, evidence }) => (
        <IssueFeatures state={state} result={result} evidence={evidence} saved={null} answers={answers} graphSnapshot={graphSnapshot} />
      )} />
      {view.kind === 'result' ? <DateWhatIf answers={answers} graphSnapshot={graphSnapshot} invoke={invoke} /> : null}
      <p className="hidden" role="status">{spoken(view)}</p>
    </div>
  );
}

/** The panel's title for "no answer" names Forge, which a visitor of this page has not met. */
const inWebWords = (view) => (view.code === 'api_network' ? { ...view, title: 'This page could not reach the ActPath service' } : view);

/** What the frame says about the answer on screen: how long the service took, or that it did not reply. */
function howAnswered(response) {
  const { kind, ms, on } = sourceOf(response?.request) ?? {};
  if (kind === 'live') return `Answered live in ${Math.max(ms / 1000, 0.1).toFixed(1)} s`;
  return kind === 'saved' ? `Answer from ${formatDate(on)}, because the service did not reply` : null;
}

/** What a screen reader says when the answer changes; the panel itself is too long to read out. */
function spoken(view) {
  if (view.kind === 'question') return `One question first: ${view.result.question.question}`;
  if (view.kind !== 'result') return '';
  const { plain_label: label, triggers } = view.result.verdict;
  return [label, triggers?.[0]?.provision].filter(Boolean).join('. ');
}
