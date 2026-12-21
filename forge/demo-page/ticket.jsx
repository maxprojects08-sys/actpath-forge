import React, { useEffect, useRef, useState } from 'react';
import { markedGroups } from './marks.js';

/** The ticket on screen: read it with the deciding words marked, or edit it and check it again. */
export function Ticket({ ticketKey, text, triggers, blank, onCheck }) {
  const [draft, setDraft] = useState(blank ? text : null);
  const edit = useRef(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    // The form goes away after a check, so the keyboard goes back to where editing starts.
    if (wasEditing.current && !draft) edit.current?.focus();
    wasEditing.current = Boolean(draft);
  }, [draft]);

  const start = () => setDraft(text);
  const finish = () => { onCheck(asTicket(draft)); setDraft(null); };
  return (
    <article className="ticket">
      <header>
        <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><rect width="16" height="16" rx="3" fill="#1868DB" /><path d="M4.5 8.2 7 10.7l4.7-5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span>{ticketKey}</span>
        {draft ? null : <button type="button" ref={edit} className="quiet" onClick={start}>Edit the text</button>}
      </header>
      {draft
        ? <Editor draft={draft} setDraft={setDraft} onCheck={finish} onCancel={blank ? null : () => setDraft(null)} />
        : (
          // Clicking the text edits it, as in Jira. The button above does the same for the keyboard.
          <div className="text" onClick={() => { if (!String(window.getSelection())) start(); }}>
            <h2><Marked text={text.summary} triggers={triggers} /></h2>
            {text.description.split('\n').filter((line) => line.trim()).map((line, i) => <p key={i}><Marked text={line} triggers={triggers} /></p>)}
          </div>
        )}
    </article>
  );
}

/** Jira needs a title, and the app reads the description: a ticket with only a title is checked by its title. */
function asTicket({ summary, description }) {
  const [title, body] = [summary.trim(), description.trim()];
  return { summary: title || body.split('\n')[0].slice(0, 80), description: body || title };
}

function Editor({ draft, setDraft, onCheck, onCancel }) {
  const first = useRef(null);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  const set = (field) => (event) => setDraft((all) => ({ ...all, [field]: event.target.value }));
  const empty = !draft.summary.trim() && !draft.description.trim();
  const submit = (event) => { event.preventDefault(); if (!empty) onCheck(); };
  const keys = (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit(event);
    if (event.key === 'Escape' && onCancel) onCancel();
  };
  return (
    <form onSubmit={submit} onKeyDown={keys}>
      <label>Title<input value={draft.summary} onChange={set('summary')} maxLength={255} placeholder="Score incoming sales leads" /></label>
      <label>Description<textarea ref={first} value={draft.description} onChange={set('description')} rows={6} maxLength={9000}
        placeholder="What should the AI do? Who uses it, and who is it about? Are you building it or buying it?" /></label>
      <div className="actions">
        <button type="submit" className="primary" disabled={empty}>Check this ticket</button>
        {onCancel ? <button type="button" className="quiet" onClick={onCancel}>Cancel</button> : null}
      </div>
    </form>
  );
}

function Marked({ text, triggers }) {
  return markedGroups(text, triggers).map(({ marked, pieces }, i) => {
    const words = pieces.map(({ text: piece, level }, j) => (level === 2 ? <b key={j}>{piece}</b> : piece));
    return marked ? <mark key={i}>{words}</mark> : <React.Fragment key={i}>{words}</React.Fragment>;
  });
}
