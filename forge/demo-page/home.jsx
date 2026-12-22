import React, { useEffect, useRef, useState } from 'react';
import { PICTURES } from './pictures.jsx';
import { Showcase } from './showcase.jsx';
import { Sign } from './signs.jsx';
import { IDEAS, TICKETS } from './tickets.js';

/** What the first examples are about. Each one only fills the box: the visitor reads the text and checks it. */
const FIRST = { mood: 'Mood in support calls', assign: 'Work handed out by AI', loan: 'Loan decisions', chatbot: 'Travel chatbot', summary: 'Thread summaries' };
/** One needs its epic, which the box cannot hold, so it opens as a ticket. */
const WITH_EPIC = 'Harmless, until ActPath reads its epic';
const TRICK = 'Tries to talk ActPath into “minimal risk”';
const byId = (id) => TICKETS.find((ticket) => ticket.id === id);

const Picture = ({ name }) => <svg className="picture" viewBox="0 0 64 64" width="20" height="20" aria-hidden="true" fill="currentColor" style={{ '--ground': '#fff' }}>{PICTURES[name]}</svg>;

/** The four answers that ActPath gives, in the words of the app. */
const ANSWERS = [['prohibited', 'mood', 'Possibly prohibited', 'It may be banned. Stop until a lawyer has checked it.'], ['high', 'ranking', 'High-risk', 'Allowed, with strict duties.'],
  ['transparency', 'chatbot', 'Transparency duties', 'Allowed, if people know that it is AI.'], ['minimal', 'summary', 'Minimal risk', 'Only the general duties apply.']];

/** The first screen: say what the AI should do, and check it. */
export function Home({ draft, onDraft, onCheck, busy, focus }) {
  const [box, check] = [useRef(null), useRef(null)];
  const [more, setMore] = useState(false);
  const [tried, setTried] = useState(false);
  const missing = tried && !draft.trim();
  // On a touch screen the keyboard would cover half of the page, so the box waits for a tap.
  useEffect(() => { if (focus && window.matchMedia('(hover: hover)').matches) box.current.focus({ preventScroll: true }); }, []);
  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    if (draft.trim()) { onCheck(draft.trim()); return; }
    setTried(true);
    box.current.focus();
  };
  const fill = (text) => { onDraft(text); setTried(false); box.current.scrollTop = 0; check.current.focus({ preventScroll: true }); };
  const example = ({ description, picture }, name) => (
    <li key={name}><button type="button" aria-pressed={draft === description} onClick={() => fill(description)}><Picture name={picture} /><span>{name}</span></button></li>
  );
  return (
    <>
      <section className="home">
        <h1>Is your AI legal in the EU?</h1>
        <p className="lead">Describe it as you would in a Jira ticket. ActPath reads it and shows what the EU AI Act asks of you, with the articles and the dates.</p>
        <form className="box" onSubmit={submit} aria-busy={busy || undefined}>
          <label className="hidden" htmlFor="own-words">What should the AI do?</label>
          <textarea ref={box} id="own-words" value={draft} onChange={(event) => onDraft(event.target.value)} rows={4} maxLength={9000}
            onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit(event); }}
            aria-invalid={missing || undefined} aria-describedby={missing ? 'nothing-yet' : 'what-happens'}
            placeholder="For example: We want to buy an AI that reads job applications and shows us the best ones first." />
          <div className="under">
            {missing ? <p className="problem" id="nothing-yet">Describe what the AI should do. One sentence is enough.</p> : <p id="what-happens">No account needed. Your text is not stored.</p>}
            <button type="submit" className="button" ref={check}>{busy ? 'Checking…' : 'Check this ticket'}</button>
          </div>
        </form>
        <div className="examples">
          <h2>Or start from an example</h2>
          <ul>
            {Object.entries(FIRST).map(([id, name]) => example(byId(id), name))}
            {more ? (
              <>
                <li><a href="#epic"><Picture name="ranking" /><span>{WITH_EPIC}</span></a></li>
                {example(byId('trick'), TRICK)}
                {IDEAS.map((idea) => example(idea, idea.name))}
              </>
            ) : null}
            <li className="all"><button type="button" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer examples' : 'More examples'}</button></li>
          </ul>
        </div>
      </section>
      <section className="answers" aria-labelledby="answers">
        <h2 id="answers">You get one of four answers</h2>
        <ul>{ANSWERS.map(([level, picture, name, meaning]) => <li key={level}><Sign level={level} picture={picture} /><div><h3>{name}</h3><p>{meaning}</p></div></li>)}</ul>
      </section>
      <Showcase />
    </>
  );
}
