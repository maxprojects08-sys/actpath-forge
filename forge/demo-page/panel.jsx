import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useClassification } from '../src/frontend/components/useClassification.js';
import { ClassificationView } from '../src/frontend/components/ResultView.jsx';
import { DateWhatIf } from '../src/frontend/components/DateWhatIf.jsx';
import { formatDate, viewState } from '../src/frontend/components/model.js';
import { IssueFeatures } from '../src/frontend/features/IssueFeatures.jsx';
import { invoke as runResolver } from './stand-ins/forge-bridge.js';
import { answerStatus } from './service.js';
import { openTicket } from './ticket-store.js';

/**
 * The app's Jira panel in a frame like the one Jira draws around it. A new `key` starts a new check. `saved` is an
 * answer to show while that check runs.
 */
export function Panel({ ticketKey, text, blank, saved, onAnswer }) {
  const heading = useRef(null);
  return (
    <div className="panel">
      <header>
        <img src="/forge/static/icons/actpath.svg" alt="" width="20" height="20" />
        <h2 ref={heading} tabIndex="-1">EU AI Act check</h2>
        {blank ? null : <Status />}
      </header>
      <div className="panel-body">
        {blank
          ? <p className="waiting">The answer appears here when you check your ticket.</p>
          : <Answer ticketKey={ticketKey} text={text} saved={saved} onAnswer={onAnswer} heading={heading} />}
      </div>
    </div>
  );
}

function Answer({ ticketKey, text, saved, onAnswer, heading }) {
  // The panel reads its work item by key, so the ticket on screen is opened just before.
  const invoke = useCallback((key, payload) => {
    openTicket({ key: ticketKey, ...text });
    if (!payload.asOf) answerStatus.reset();
    return runResolver(key, payload);
  }, [ticketKey, text]);
  const live = useClassification('classifyIssue', { invoke, warmUp: false });
  const [waiting, setWaiting] = useState(Boolean(saved));
  if (waiting && !live.loading) setWaiting(false);
  const state = waiting && live.loading ? { ...live, view: viewState(saved), response: saved, loading: false } : live;
  const { view, response, answers } = state;
  useEffect(() => { if (view.kind !== 'loading' && view.kind !== 'idle') onAnswer(view); }, [view.kind, response]);
  // Answering a question takes its buttons away. Keep the keyboard in the panel instead of at the top of the page.
  const inside = useRef(false);
  useEffect(() => { if (inside.current && document.activeElement === document.body) heading.current?.focus({ preventScroll: true }); }, [view.kind]);
  const graphSnapshot = response?.graph?.snapshot;
  return (
    <div className="answer" onFocus={() => { inside.current = true; }} onBlur={(event) => { if (event.relatedTarget) inside.current = false; }}>
      {/* No `extraActions` and no `tabs`: saving, the plan, the review and linked work need the installed app. */}
      <ClassificationView
        state={state}
        kind="issue"
        features={({ result, evidence }) => (
          <IssueFeatures state={state} result={result} evidence={evidence} saved={null} answers={answers} graphSnapshot={graphSnapshot} />
        )}
        todo={view.kind === 'result' ? <DateWhatIf answers={answers} graphSnapshot={graphSnapshot} current={view.result} invoke={invoke} /> : null}
      />
      <p className="hidden" role="status">{spoken(view)}</p>
    </div>
  );
}

/** What a screen reader says when the answer changes; the panel itself is too long to read out. */
function spoken(view) {
  if (view.kind === 'question') return `One question first: ${view.result.question.question}`;
  if (view.kind !== 'result') return '';
  const { plain_label: label, triggers } = view.result.verdict;
  return [label, triggers?.[0]?.provision].filter(Boolean).join('. ');
}

function Status() {
  const { kind, ms, on } = useSyncExternalStore(answerStatus.subscribe, answerStatus.current, answerStatus.current);
  const text = {
    live: () => `Answered live in ${Math.max(ms / 1000, 0.1).toFixed(1)} s`,
    saved: () => `Answer from ${formatDate(on)}, because the service did not reply`,
  }[kind];
  return <p className="status" data-kind={kind}>{text?.()}</p>;
}
