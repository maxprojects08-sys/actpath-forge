import React, { useMemo } from 'react';
import { newLetters } from './changes.js';
import { markedGroups } from './marks.js';
import { OWN } from './tickets.js';

/** The ticket that was checked, with the deciding words marked. After a change, `was` is the text before. A visitor's own text is no ticket, so it has no key. */
export function Ticket({ ticketKey, type = 'Task', text, was, words, onEdit, children }) {
  return (
    <article className="ticket">
      <header>{text.summary === OWN.summary ? <span>Your text</span> : <><TypeIcon type={type} /><span>{ticketKey}</span></>}{was ? <span className="version">Changed text</span> : null}<button type="button" className="quiet" onClick={onEdit}><Drawn d={PENCIL} />Edit the text</button></header>
      {/* A changed text is a new one to the marker, in the same card. */}
      <div key={`${text.summary}\n${text.description}`} className="text">
        {text.summary === OWN.summary ? null : <h2><Marked text={text.summary} was={was?.summary} words={words} /></h2>}
        {text.description === text.summary ? null : text.description.split('\n').filter((line) => line.trim()).map((line, i) => <p key={i}><Marked text={line} was={was?.description} words={words} /></p>)}
      </div>
      {text.linked ? <Linked key={text.linked.key} item={text.linked} was={was?.linked} words={words} /> : null}
      {children}
    </article>
  );
}

/** A small line drawing in a button, for the eye only: the button's name stays its text. */
const Drawn = ({ d }) => <svg aria-hidden="true" className="drawn" viewBox="0 0 16 16" width="16" height="16"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const PENCIL = 'M10.8 2.7 13.3 5.2 5.4 13.1 2.4 13.6 2.9 10.6ZM9.2 4.3l2.5 2.5';
/** In the button that changes the ticket: a turn to another version, and the way back. */
export const Turn = ({ back }) => <Drawn d={back ? 'M6 3 2.5 6.5 6 10M2.5 6.5h7a4 4 0 0 1 0 7H7' : 'M2.6 6.6A5.6 5.6 0 0 1 12.7 5M13.2 2.2V5.4H10M13.4 9.4A5.6 5.6 0 0 1 3.3 11M2.8 13.8V10.6H6'} />;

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
        <span>{type} {key}</span> <a href={`#${key}`}><Marked text={summary} was={was?.summary} words={words} /></a>
      </h3>
      <p><Marked text={description} was={was?.description} words={words} /></p>
      <p className="note">Example data. In Jira, ActPath reads linked work through Teamwork Graph.</p>
    </section>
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
