import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CONTACT, INSTALL, MEASURED, PRIVACY, SOURCE } from './links.js';
import { QUIZ, XRAY } from './places.js';
import { Facts } from './facts.jsx';
import { calm } from './moving.js';
import { OWN } from './tickets.js';
import { Mark } from './top.jsx';

/**
 * A picture settles into its place once, when it comes into view. Until then it only stands a little lower: it is never
 * faded, so a print or a picture of the whole page has no holes.
 */
function useSettle(section) {
  useEffect(() => {
    if (calm() || !window.IntersectionObserver) return undefined;
    const frames = [...section.current.querySelectorAll('.frame')].filter((frame) => frame.getBoundingClientRect().top > window.innerHeight);
    const settle = (frame) => { delete frame.dataset.below; };
    const watch = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) if (isIntersecting) { settle(target); watch.unobserve(target); }
    }, { threshold: 0.12 });
    for (const frame of frames) { frame.dataset.below = ''; watch.observe(frame); }
    return () => { watch.disconnect(); frames.forEach(settle); };
  }, [section]);
}

/** The pictures wait for the rest of the page, but not for the visitor: a picture of the whole page has them too. */
function usePicturesNow(section) {
  useEffect(() => { section.current.querySelectorAll('img').forEach((picture) => { picture.loading = 'eager'; }); }, [section]);
}

const source = (name) => `/demo/showcase/${name}.webp`;

/** The picture in its full size, over the page. It grows out of the small one and goes back into it. */
function Enlarged({ of: [name, width, height], alt, from, onClose }) {
  const [dialog, picture] = [useRef(null), useRef(null)];
  const move = (direction) => {
    if (calm() || !picture.current.animate) return null;
    const [small, large] = [from.current.getBoundingClientRect(), picture.current.getBoundingClientRect()];
    const there = `translate(${small.left - large.left}px, ${small.top - large.top}px) scale(${small.width / large.width})`;
    return picture.current.animate([{ transform: there }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)', direction, fill: 'both' });
  };
  useLayoutEffect(() => { dialog.current.showModal(); move('normal'); }, []);
  const leaving = useRef(false);
  const close = (event) => {
    event?.preventDefault();
    if (leaving.current) return;
    leaving.current = true;
    const back = move('reverse');
    if (!back) { onClose(); return; }
    dialog.current.dataset.leaving = '';
    back.onfinish = onClose;
  };
  return (
    <dialog ref={dialog} className="enlarged" aria-label="The picture in full size" onCancel={close} onClose={onClose} onClick={(event) => { if (event.target.tagName !== 'IMG') close(); }}>
      <div className="room"><img ref={picture} src={source(name)} width={width} height={height} alt={alt} /></div>
      <button type="button" className="button second">Close</button>
    </dialog>
  );
}

/** A picture of the app. `small` is another one for phones, where the wide one could not be read: [name, width, height]. */
function Shot({ of, small, alt, light, children }) {
  const [name, width, height] = of;
  const [large, setLarge] = useState(false);
  const [frame, button] = [useRef(null), useRef(null)];
  const close = () => { setLarge(false); button.current.focus({ preventScroll: true }); };
  return (
    <figure className={`shot shot-${name}`}>
      <div className="frame">
        <picture ref={frame}>
          {small ? <source media="(max-width: 699px)" srcSet={source(small[0])} width={small[1]} height={small[2]} /> : null}
          <img src={source(name)} width={width} height={height} alt={alt} loading="lazy" decoding="sync" />
          {light}
        </picture>
        <button type="button" ref={button} className="enlarge" aria-haspopup="dialog" aria-label={`Enlarge the picture: ${NAMES[name]}`} onClick={() => setLarge(true)}><span aria-hidden="true">Enlarge</span></button>
      </div>
      {children ? <figcaption>{children}</figcaption> : null}
      {large ? <Enlarged of={of} alt={alt} from={frame} onClose={close} /> : null}
    </figure>
  );
}
const NAMES = { jira: 'the check in Jira', confluence: 'the check in Confluence', rovo: 'the agent in Rovo', register: 'the register' };

/** What a picture shows, and where: left, top, right and bottom in percent, in the wide picture and in the one for phones, if it is there too. */
const IN_JIRA = [
  ['The verdict', 'The risk level in plain words, with the article behind it.', [3.6, 50.3, 50, 61], [3, 12.5, 97, 37]],
  ['The reason', 'The words of the ticket that decided it.', [3.6, 68.8, 50, 73.1], [3, 59, 97, 69.5]],
  ['Your role', 'Using an AI and building one come with different duties.', [4, 73.6, 44.9, 87], [4.2, 71.2, 49.3, 96]],
  ['The fine', 'The maximum that the AI Act sets for this kind of breach.', [45.1, 73.6, 97.2, 87], [50.6, 71.2, 95.8, 96]],
];
const IN_REGISTER = [
  ['Act now', 'What may be banned, or got a new verdict after an edit.', [20.9, 2.4, 40.3, 23.4], [34.8, 3.4, 65.2, 64]],
  ['Next date', 'When the next duties start, and for how many systems.', [59.7, 2.4, 79.1, 23.4], [3.4, 64.6, 49.6, 96.2]],
  ['To review', 'Results that nobody has signed off yet.', [79.1, 2.4, 98.6, 23.4], [50.4, 64.6, 96.6, 96.2]],
  ['For the auditor', 'One file with every system, its verdict, articles and dates.', [79.2, 45.9, 98.8, 52.6]],
];
const place = (name, [left, top, right, bottom]) => ({ [`--${name}-x`]: `${left}%`, [`--${name}-y`]: `${top}%`, [`--${name}-w`]: `${right - left}%`, [`--${name}-h`]: `${bottom - top}%` });

/** A picture with a button for each part that is worth a look. A press lights the part up, a second one gives the whole picture back. */
function ShotWithParts({ parts, ...props }) {
  const [part, setPart] = useState(-1);
  // The light keeps its last place while it fades out.
  const [last, setLast] = useState(0);
  const light = useRef(null);
  const show = (n) => { setPart(n === part ? -1 : n); setLast(n); };
  // The part may stand below the window or under the bar. The light is still on its way there, so its place is worked out.
  useEffect(() => {
    if (part < 0) return;
    const [, , wide, small] = parts[part];
    const [, from, , to] = (window.matchMedia('(max-width: 699px)').matches && small) || wide;
    const { top, height } = light.current.parentElement.getBoundingClientRect();
    const above = top + (height * from) / 100 - document.querySelector('.top').offsetHeight - 24;
    const below = top + (height * to) / 100 - window.innerHeight + 24;
    const by = above < 0 ? above : Math.min(Math.max(below, 0), above);
    if (by) window.scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' });
  }, [part, parts]);
  return (
    <>
      <div className="parts">
        <ul>{parts.map(([name, , , small], n) => <li key={name} className={small ? undefined : 'wide-only'}><button type="button" aria-pressed={n === part} onClick={() => show(n)}>{name}</button></li>)}</ul>
        <p role="status"><span key={part}>{part < 0 ? 'Choose a part to find it in the picture.' : parts[part][1]}</span></p>
      </div>
      <Shot {...props} light={<span ref={light} className="light" data-on={part >= 0 || undefined} style={{ ...place('wide', parts[last][2]), ...place('small', parts[last][3] ?? parts[0][3]) }} />} />
    </>
  );
}

/** The home page below the text box: the installed app, in Jira, in Confluence, in Rovo and in its register. */
export function Showcase() {
  const section = useRef(null);
  useSettle(section);
  usePicturesNow(section);
  return (
    <section ref={section} className="showcase" aria-labelledby="showcase">
      <header>
        <h2 id="showcase">In Jira, the answer is on the ticket</h2>
        <p>Add the check to a ticket and it stays under the description: the verdict, your role and the maximum fine. Once it is saved, whoever opens the ticket next sees it too.</p>
      </header>
      <ShotWithParts parts={IN_JIRA} of={['jira', 1887, 1198]} small={['jira-small', 720, 760]}
        alt="A Jira work item about an AI tool that listens to support calls. Under its description, ActPath says: possibly prohibited, Article 5. Your role: deployer. Maximum fine: €35 million if confirmed, or 7% of turnover." />
      <div className="pair">
        <article>
          <h3>Check a design in Confluence</h3>
          <p>Open the check from the line under the page title, before anyone starts to build.</p>
          <Shot of={['confluence', 960, 1156]} alt="ActPath’s panel on the Confluence page “Candidate ranking service”: high-risk, 8 duties for a deployer, next date 2 December 2027, maximum fine €15 million or 3% of turnover." />
        </article>
        <article>
          <h3>Ask Rovo about a ticket</h3>
          <p>The ActPath agent reads the linked work too. If a fact is missing, it asks you.</p>
          <Shot of={['rovo', 1080, 1300]} alt="A chat with the ActPath agent in Rovo. Asked whether the AI in a work item is high-risk, it quotes a comment about candidates and asks: did you build or provide the AI, or do you use an AI built by someone else?" />
        </article>
      </div>
      <header>
        <h2>See every AI system in one register</h2>
        <p>Checked tickets and pages are listed together, the most serious first, with your role and the next date. Export the list when an auditor asks for it.</p>
      </header>
      <ShotWithParts parts={IN_REGISTER} of={['register', 2160, 1282]} small={['register-small', 704, 704]}
        alt="ActPath’s AI Act register: 8 AI systems checked, 2 need action now, 3 are high-risk, the next duties start in 345 days, 1 waits for review.">The Confluence panel and the register show example data.</ShotWithParts>
    </section>
  );
}

const COLUMNS = [
  ['Try it here', [['Check a ticket', `#${OWN.id}`], ['Backlog X-ray', `#${XRAY.id}`], ['Quiz', `#${QUIZ.id}`]]],
  ['The app', [['Install', INSTALL], ['Source code', SOURCE], ['Test results', MEASURED], ['Privacy', PRIVACY], ['Contact', CONTACT]]],
];

/** The foot of every screen: what this page is, then the ways on. `at` is the place on screen, `onHome` empties the box. */
export function SiteFooter({ at, onHome }) {
  // A link to the place that is already open would do nothing, so it leads back to the top.
  const follow = (href) => {
    if (href === `#${at.id}`) return (event) => { event.preventDefault(); window.scrollTo(0, 0); };
    return href === `#${OWN.id}` ? onHome : undefined;
  };
  return (
    <footer className="site-foot">
      <Facts />
      <div className="wide ways">
        <div>
          <p className="name"><Mark />ActPath</p>
          <p>EU AI Act checks for Jira and Confluence. Made for Codegeist 2026.</p>
          <p>Legal information, not legal advice.</p>
        </div>
        {COLUMNS.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>{links.map(([name, href]) => <li key={name}><a href={href} onClick={follow(href)}><span>{name}</span></a></li>)}</ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
