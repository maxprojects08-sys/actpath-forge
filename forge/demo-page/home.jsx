import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { calm } from './moving.js';
import { PICTURES } from './pictures.jsx';
import { Showcase } from './showcase.jsx';
import { useDrawnSigns } from './signs-seen.js';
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

/** The four answers that ActPath gives, in the words of the app, each with an example that gets it. */
const ANSWERS = [['prohibited', 'mood', 'Possibly prohibited', 'It may be banned in the EU. Stop until a lawyer has checked it.', 'mood'],
  ['high', 'ranking', 'High-risk', 'Allowed, with strict duties.', 'epic'],
  ['transparency', 'chatbot', 'Transparency duties', 'Allowed, if people know it is AI.', 'chatbot'],
  ['minimal', 'summary', 'Minimal risk', 'Only the general duties apply.', 'summary']];

const TITLE = 'Is your AI legal in the EU?'.split(' ');
/**
 * How far the first screen has come in, in milliseconds. The page's plain HTML starts it while this script is still on its
 * way, and React puts its own copy in that place, which goes on from there (home.css). Asked while the plain one is still
 * there. Whenever the visitor comes back to this screen it only fades in as a whole.
 */
function howFar() {
  if (typeof document === 'undefined') return undefined;
  const plain = document.querySelector('.home');
  const since = plain?.getAnimations?.()[0]?.currentTime ?? 10_000;
  return { '--since': `${since}ms`, ...(plain ? { '--faded': `${since}ms` } : null) };
}

const HINT = ['For example: ', 'We want to buy an AI that reads job applications and ranks them.'];
const LETTER = 30;
/** Whether the example has been written before. It is once, on the first visit. */
let written = false;
/**
 * Writes the example in the empty box letter by letter, so that it shows as a place to write. It is there at once as soon as
 * the visitor turns to the box or chooses an example. The letters go straight to the element: nothing else has to be drawn.
 */
function useWrittenHint(box, draft) {
  const finish = useRef(() => {});
  useLayoutEffect(() => {
    const field = box.current;
    // Who has had the whole sentence in view for long may be reading it.
    const late = performance.now() - (performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now()) > 2500;
    if (written || late || calm() || field.value || document.activeElement === field) { written = true; return undefined; }
    written = true;
    let frame;
    // An empty box is as high as the hint in it, and must not grow with each line.
    field.style.minHeight = `${field.offsetHeight}px`;
    [field.placeholder] = HINT;
    const from = performance.now() + 350;
    const end = () => {
      cancelAnimationFrame(frame);
      field.removeEventListener('focus', end);
      field.placeholder = HINT.join('');
      field.style.minHeight = '';
    };
    const write = (now) => {
      const letters = Math.max(0, Math.floor((now - from) / LETTER));
      if (letters >= HINT[1].length) { end(); return; }
      field.placeholder = HINT[0] + HINT[1].slice(0, letters);
      frame = requestAnimationFrame(write);
    };
    frame = requestAnimationFrame(write);
    field.addEventListener('focus', end);
    finish.current = end;
    return end;
  }, []);
  useLayoutEffect(() => { if (draft) finish.current(); }, [draft]);
}

/** The first screen: say what the AI should do, and check it. */
export function Home({ draft, onDraft, onCheck, busy, note, focus, caret }) {
  const [form, box, check] = [useRef(null), useRef(null), useRef(null)];
  const [more, setMore] = useState(false);
  const [tried, setTried] = useState(false);
  const [filled, setFilled] = useState(0);
  const signs = useDrawnSigns();
  const [comingIn] = useState(howFar);
  useWrittenHint(box, draft);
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
    // The text is all there with the click. It only becomes clear from a little above its place.
    if (!calm()) box.current.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    check.current.focus({ preventScroll: true });
    form.current.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  }, [filled]);
  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    if (draft.trim()) { onCheck(draft.trim()); return; }
    setTried(true);
    box.current.focus();
  };
  const fill = (text) => { onDraft(text); setTried(false); setFilled((times) => times + 1); };
  const example = ({ description, picture }, name, i) => (
    <li key={name} style={{ '--i': i }}><button type="button" aria-pressed={draft === description} onClick={() => fill(description)}><Picture name={picture} /><span>{name}</span></button></li>
  );
  return (
    <>
      <section className="home" style={comingIn}>
        <h1>{TITLE.map((word, i) => <React.Fragment key={word}><span style={{ '--i': i }}>{word}</span>{i < TITLE.length - 1 ? ' ' : null}</React.Fragment>)}</h1>
        <p className="lead">Say in one sentence what the AI does and who it affects. ActPath shows what the EU AI Act asks of you.</p>
        <form className="box" ref={form} onSubmit={submit} aria-busy={busy || undefined} data-chosen={chosen || undefined}>
          <label className="hidden" htmlFor="own-words">What should the AI do?</label>
          <textarea ref={box} id="own-words" value={draft} onChange={(event) => onDraft(event.target.value)} rows={4} maxLength={9000} readOnly={busy}
            onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit(event); }}
            aria-invalid={missing || undefined} aria-describedby="what-next"
            placeholder={HINT.join('')} />
          <div className="under">
            {missing ? <p key="missing" id="what-next" className="problem" role="alert">Describe what the AI should do. One sentence is enough.</p>
              : <p key={note ?? (chosen ? 'chosen' : 'next')} id="what-next">{note ?? (chosen ? 'Change it if you like, then check it.' : <><Icon name="lock" />No account needed. Your text is not stored.</>)}</p>}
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
            {example(byId('summary'), THREADS, 0)}
            {IDEAS.map((idea, i) => example(idea, idea.name, i + 1))}
            {example(byId('trick'), TRICK, 6)}
            <li style={{ '--i': 6 }}><a href="#epic"><Picture name="ranking" /><span>{WITH_EPIC} <small>Opens the ticket</small></span></a></li>
          </ul>
        </div>
      </section>
      <section className="answers" aria-labelledby="answers">
        <h2 id="answers">The four risk levels</h2>
        <ul ref={signs}>{ANSWERS.map(([level, picture, name, meaning, ticket]) => (
          <li className="lifts" key={level} data-level={level}>
            <Sign level={level} picture={picture} />
            <div><h3>{name}</h3><p>{meaning}</p><a href={`#${ticket}`} aria-label={`See an example: ${name}`}>See an example</a></div>
          </li>
        ))}</ul>
      </section>
      <Showcase />
    </>
  );
}
