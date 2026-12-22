import React, { useEffect, useMemo, useRef, useState } from 'react';
import { newLetters } from './changes.js';
import { markedGroups } from './marks.js';
import { OWN } from './tickets.js';

/**
 * The ticket on screen: read it with the deciding words marked, or edit it (`draft` is the text in the form) and check it
 * again. Without a `text` there is nothing to go back to, so the form has no Cancel. After a change, `was` is the text before.
 */
export function Ticket({ ticketKey, type = 'Task', text, was, words, draft, onDraft, onCheck }) {
  const edit = useRef(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    // The form goes away after a check, so the keyboard goes back to where editing starts.
    if (wasEditing.current && !draft) edit.current?.focus({ preventScroll: true });
    wasEditing.current = Boolean(draft);
  }, [draft]);
  const start = () => onDraft(text);
  const head = <><TypeIcon type={type} /><span>{ticketKey}</span></>;
  return (
    <article className="ticket">
      {draft
        ? <Editor draft={draft} onDraft={onDraft} onCheck={() => onCheck(asTicket(draft))} onCancel={text ? () => onDraft(null) : null}>{head}</Editor>
        : (
          <>
            <header>{head}<button type="button" ref={edit} className="quiet" onClick={start}>Edit the text</button></header>
            {/* Clicking the text edits it, as in Jira. The button above does the same for the keyboard. */}
            <div className="text" onClick={() => { if (!String(window.getSelection())) start(); }}>
              <h2><Marked text={text.summary} was={was?.summary} words={words} /></h2>
              {text.description === text.summary ? null : text.description.split('\n').filter((line) => line.trim()).map((line, i) => <p key={i}><Marked text={line} was={was?.description} words={words} /></p>)}
            </div>
          </>
        )}
      {text?.linked ? <Linked item={text.linked} was={was?.linked} words={words} /> : null}
    </article>
  );
}

/** Jira's icon for a kind of work item. */
const TypeIcon = ({ type }) => (
  <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
    <rect width="16" height="16" rx="3" fill={type === 'Epic' ? '#964AC0' : '#1868DB'} />
    {type === 'Epic' ? <path d="M8.9 3 4.8 8.7h2.9L7.1 13l4.1-5.7H8.3z" fill="#fff" />
      : <path d="M4.5 8.2 7 10.7l4.7-5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
  </svg>
);

/** The work item this one belongs to. ActPath reads it too, and the words that decide can be in there. */
function Linked({ item: { key, type, summary, description }, was, words }) {
  return (
    <section className="linked">
      <h3>
        <TypeIcon type={type} />
        <span>{type} {key}</span> <a href={`#${key}`}><Marked text={summary} words={words} /></a>
      </h3>
      <p><Marked text={description} was={was?.description} words={words} /></p>
      <p className="note">Example data. In Jira, ActPath reads linked work through Teamwork Graph.</p>
    </section>
  );
}

/**
 * What the form holds as a ticket, or null while there is nothing to check. A visitor may only write a title; the panel
 * needs a description, so the title is that too.
 */
function asTicket({ summary, description }) {
  const [title, body] = [summary.trim(), description.trim()];
  if (body) return { summary: title || OWN.summary, description: body };
  return title && title !== OWN.summary ? { summary: title, description: title } : null;
}

/** The window gets this much lower at once only when the keyboard of a phone opens. */
const KEYBOARD_PX = 150;
/** One thing to do: say what the AI does. The title is sent too, but it is filled in, so it stands beside the key, like a note. */
function Editor({ children, draft, onDraft, onCheck, onCancel }) {
  const first = useRef(null);
  // On a touch screen the keyboard would cover the ready-made tickets, so an empty form waits for a tap.
  useEffect(() => { if (!draft.blank || window.matchMedia('(hover: hover)').matches) first.current?.focus({ preventScroll: true }); }, []);
  // What the keyboard leaves of the window is just enough for the fields and the button.
  useEffect(() => {
    const seen = window.visualViewport;
    let { height } = seen;
    const resized = () => {
      const { form } = first.current;
      if (height - seen.height > KEYBOARD_PX && form.contains(document.activeElement)) window.scrollBy(0, form.getBoundingClientRect().top - seen.offsetTop - 8);
      ({ height } = seen);
    };
    seen.addEventListener('resize', resized);
    return () => seen.removeEventListener('resize', resized);
  }, []);
  const set = (field) => (event) => onDraft({ ...draft, [field]: event.target.value });
  const ready = Boolean(asTicket(draft));
  const [tried, setTried] = useState(false);
  const missing = tried && !ready;
  const submit = (event) => { event.preventDefault(); if (ready) { onCheck(); return; } setTried(true); first.current?.focus(); };
  const keys = (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit(event);
    if (event.key === 'Escape') onCancel?.();
  };
  return (
    <form onSubmit={submit} onKeyDown={keys}>
      <header>{children}<label className="title">Title<input value={draft.summary} onChange={set('summary')} maxLength={255} /></label></header>
      <label className="what"><span className="hidden">Description: </span>What should the AI do?<textarea ref={first} id="own-words" value={draft.description} onChange={set('description')} rows={4} maxLength={9000}
        aria-invalid={missing || undefined} aria-describedby={missing ? 'nothing-yet' : undefined}
        placeholder="Who will use it, and who is it about? Are you building it or buying it?" /></label>
      {missing ? <p className="problem" id="nothing-yet">Describe what the AI should do. One sentence is enough.</p> : null}
      <div className="actions">
        <button type="submit" className="button">Check this ticket</button>
        {onCancel ? <button type="button" className="quiet" onClick={onCancel}>Cancel</button> : null}
      </div>
    </form>
  );
}

function Marked({ text, was, words }) {
  const added = useMemo(() => newLetters(text, was), [text, was]);
  return markedGroups(text, words, added).map(({ marked, pieces }, i) => {
    const words = pieces.map(({ text: piece, level, added: isNew }, j) => {
      const shown = isNew ? <ins key={j}>{piece}</ins> : piece;
      return level === 2 ? <b key={j}>{shown}</b> : shown;
    });
    return marked ? <mark key={i}>{words}</mark> : <React.Fragment key={i}>{words}</React.Fragment>;
  });
}
