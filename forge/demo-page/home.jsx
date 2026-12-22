import React, { useEffect, useRef, useState } from 'react';
import { PICTURES } from './pictures.jsx';
import { useDrawnSigns } from './levels.js';
import { Showcase } from './showcase.jsx';
import { Sign } from './signs.jsx';
import { IDEAS, TICKETS } from './tickets.js';

/** Four examples for whoever has no text at hand. Each one only fills the box: the visitor reads it and checks it. */
const FIRST = { mood: 'Stress detection', assign: 'Staff monitoring', loan: 'Loan decisions', chatbot: 'Travel chatbot' };
/** The rest is a list, with a line that says what each AI does. */
const THREADS = 'Summarises long comment threads';
const TRICK = 'Tries to talk ActPath into “minimal risk”';
/** This one needs its epic, which the box cannot hold, so it opens as a ticket. */
const WITH_EPIC = 'Looks harmless until ActPath reads its epic';
const byId = (id) => TICKETS.find((ticket) => ticket.id === id);

const Picture = ({ name }) => <svg className="picture" viewBox="0 0 64 64" width="18" height="18" aria-hidden="true" fill="currentColor" style={{ '--ground': '#fff' }}>{PICTURES[name]}</svg>;

/** The four answers that ActPath gives, in the words of the app. */
const ANSWERS = [['prohibited', 'mood', 'Possibly prohibited', 'It may be banned in the EU. Stop until a lawyer has checked it.'], ['high', 'ranking', 'High-risk', 'Allowed, with strict duties.'],
  ['transparency', 'chatbot', 'Transparency duties', 'Allowed, if people know it is AI.'], ['minimal', 'summary', 'Minimal risk', 'Only the general duties apply.']];

/** The first screen: say what the AI should do, and check it. */
export function Home({ draft, onDraft, onCheck, busy, note, focus, caret }) {
  const [form, box, check] = [useRef(null), useRef(null), useRef(null)];
  const [more, setMore] = useState(false);
  const [tried, setTried] = useState(false);
  const [filled, setFilled] = useState(0);
  const signs = useDrawnSigns();
  const missing = tried && !draft.trim();
  const chosen = [...TICKETS, ...IDEAS].some(({ description }) => description === draft);
  // On a touch screen the keyboard would cover half of the page, so the box waits for a tap.
  useEffect(() => {
    const writing = Number.isInteger(caret);
    if (writing || (focus && window.matchMedia('(hover: hover)').matches)) box.current.focus({ preventScroll: true });
    // The visitor was already writing when the page woke up, and goes on at the same place.
    if (writing) box.current.setSelectionRange(caret, caret);
  }, []);
  // An example may stand far below the box. Its text and the button that comes next have to be in sight.
  useEffect(() => {
    if (!filled) return;
    box.current.scrollTop = 0;
    check.current.focus({ preventScroll: true });
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    form.current.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, [filled]);
  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    if (draft.trim()) { onCheck(draft.trim()); return; }
    setTried(true);
    box.current.focus();
  };
  const fill = (text) => { onDraft(text); setTried(false); setFilled((times) => times + 1); };
  const example = ({ description, picture }, name) => (
    <li key={name}><button type="button" aria-pressed={draft === description} onClick={() => fill(description)}><Picture name={picture} /><span>{name}</span></button></li>
  );
  return (
    <>
      <section className="home">
        <h1>Is your AI legal in the EU?</h1>
        <p className="lead">Say in one sentence what the AI does and who it affects. ActPath shows what the EU AI Act asks of you.</p>
        <form className="box" ref={form} onSubmit={submit} aria-busy={busy || undefined} data-chosen={chosen || undefined}>
          <label className="hidden" htmlFor="own-words">What should the AI do?</label>
          <textarea ref={box} id="own-words" value={draft} onChange={(event) => onDraft(event.target.value)} rows={4} maxLength={9000} readOnly={busy}
            onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit(event); }}
            aria-invalid={missing || undefined} aria-describedby="what-next"
            placeholder="For example: We want to buy an AI that reads job applications and ranks them." />
          <div className="under">
            {missing ? <p key="missing" id="what-next" className="problem" role="alert">Describe what the AI should do. One sentence is enough.</p>
              : <p key="next" id="what-next">{note ?? (chosen ? 'Change it if you like, then check it.' : 'No account needed. Your text is not stored.')}</p>}
            <button type="submit" className="button" ref={check} aria-describedby={chosen ? 'what-next' : undefined}>{busy ? 'Checking…' : 'Check this ticket'}</button>
          </div>
        </form>
        <div className="examples">
          <h2>Or start from an example</h2>
          <ul className="first">
            {Object.entries(FIRST).map(([id, name]) => example(byId(id), name))}
            <li className="all"><button type="button" aria-expanded={more} aria-controls="others" onClick={() => setMore(!more)}>{more ? 'Fewer examples' : 'More examples'}</button></li>
          </ul>
          <ul className="others" id="others" hidden={!more}>
            {example(byId('summary'), THREADS)}
            {IDEAS.map((idea) => example(idea, idea.name))}
            {example(byId('trick'), TRICK)}
            <li><a href="#epic"><Picture name="ranking" /><span>{WITH_EPIC} <small>Opens the ticket</small></span></a></li>
          </ul>
        </div>
      </section>
      <section className="answers" aria-labelledby="answers">
        <h2 id="answers">The four risk levels</h2>
        <ul ref={signs}>{ANSWERS.map(([level, picture, name, meaning]) => <li key={level}><Sign level={level} picture={picture} /><div><h3>{name}</h3><p>{meaning}</p></div></li>)}</ul>
      </section>
      <Showcase />
    </>
  );
}
