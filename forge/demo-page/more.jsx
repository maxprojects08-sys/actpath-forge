import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { DateWhatIf } from '../src/frontend/components/DateWhatIf.jsx';
import { GraphContext } from '../src/frontend/components/GraphContext.jsx';
import { WhyTab } from '../src/frontend/components/WhyTab.jsx';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';
import { GraphImpact } from '../src/frontend/features/GraphImpact.jsx';
import { verdictLine } from '../src/frontend/features/lines.js';
import { RouteMap } from '../src/frontend/features/RouteMap.jsx';
import { ShipVersion } from '../src/frontend/features/ShipVersion.jsx';
import { planChanges } from '../src/shipversion/plan.js';
import { calm } from './moving.js';

/** The ticket's own text and the text of its linked work, which the app sends as one. */
function evidenceIn({ request, graph } = {}) {
  const [text, linkedText] = String(request?.description ?? '').split(`\n\n${GRAPH_CONTEXT_HEADING}\n`);
  return { text, linkedText, hasLinkedWork: Number(graph?.used) > 0 };
}

/**
 * What the panel knows besides the verdict and the duties: the app's own features, each behind a button. A part is built
 * when it is opened for the first time, so nothing is computed that nobody asked for, and it is kept when it is closed.
 * `history` holds the questions this visitor has answered.
 */
export function More({ state: { response, answers, view }, state, history, invoke }) {
  const box = useRef(null);
  const [open, setOpen] = useState({});
  const [version, setVersion] = useState(null);
  const { result } = view;
  const { snapshot: graphSnapshot, context, used } = response?.graph ?? {};
  const evidence = evidenceIn(response);
  const fromJira = (context?.used ?? []).some(({ via }) => via === 'jira');
  const shared = { state, result, answers, evidence: { ...evidence, fromJira } };
  const line = verdictLine(result);
  const ships = line?.rank === 0 || planChanges(result, evidence.text).count > 0;
  const toggle = (id) => () => setOpen((all) => ({ ...all, [id]: !all[id] }));
  const choose = (next) => {
    setVersion(next);
    if (next) setOpen((all) => ({ ...all, route: true }));
  };
  // The map draws the way of a chosen version too, and it stands above the versions. So go there.
  useEffect(() => {
    if (version) box.current.querySelector('[data-part="route"]').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }, [version]);
  // The button of this page already said "Find a version you can ship", so the app's own one is pressed with it.
  useEffect(() => { if (open.ship) box.current.querySelector('[data-part="ship"] [data-testid="actpath-ship"] button')?.click(); }, [open.ship === undefined]);

  const parts = [
    ['route', 'How ActPath got there', <RouteMap {...shared} kind="issue" version={version} onClearVersion={() => choose(null)} />],
    ships && ['ship', 'Find a version you can ship', <ShipVersion {...shared} kind="issue" saved={null} graphSnapshot={graphSnapshot} version={version} onVersion={choose} canComment={false} />],
    used > 0 && ['linked', 'What its epic changed', <><GraphImpact {...shared} graphSnapshot={graphSnapshot} fromJira={fromJira} /><GraphContext initial={context} inCheck canPublish={false} /></>],
    ['why', 'The law behind the verdict', <WhyTab result={result} answers={answers} evidence={evidence} history={history} graph={response?.graph} description={response?.request?.description} />],
    ['date', 'What applies on another date', <DateWhatIf answers={answers} graphSnapshot={graphSnapshot} current={result} invoke={invoke} />],
  ];
  return (
    <div className="more" ref={box}>
      {parts.filter(Boolean).map(([id, name, content]) => <Part key={id} id={id} name={name} open={open[id]} onToggle={toggle(id)}>{content}</Part>)}
    </div>
  );
}

/** `open` is undefined until the visitor asks for this part. */
function Part({ id, name, open, onToggle, children }) {
  const inside = useId();
  return (
    <section data-part={id}>
      <h3><Opener open={open} inside={inside} onToggle={onToggle}>{name}</Opener></h3>
      <Fold id={inside} className="inside" open={Boolean(open)}>{open === undefined ? null : children}</Fold>
    </section>
  );
}

/** The button of a part: its name, and a plus that turns into a minus (`result.css`). */
export function Opener({ open, inside, onToggle, children }) {
  return <button type="button" className="opener" aria-expanded={Boolean(open)} aria-controls={inside} onClick={onToggle}><span>{children}</span></button>;
}

/**
 * What a button opens and closes. `result.css` moves its height. While it moves, it is cut off at its edge (no `data-still`);
 * once it is still, it is either there without any edge, or gone for the keyboard and for screen readers too.
 */
export function Fold({ open, children, ...inside }) {
  const box = useRef(null);
  const [last, setLast] = useState(open);
  const [still, setStill] = useState(true);
  if (last !== open) { setLast(open); setStill(false); }
  useLayoutEffect(() => {
    if (still) return undefined;
    // Nothing moves for a visitor who wants no movement, nor while the fold is not on screen.
    const moves = box.current.getAnimations();
    if (!moves.length) { setStill(true); return undefined; }
    let over = false;
    Promise.allSettled(moves.map(({ finished }) => finished)).then(() => { if (!over) setStill(true); });
    return () => { over = true; };
  }, [open, still]);
  return (
    <div className="fold" ref={box} data-open={open ? '' : undefined} data-still={still ? '' : undefined} inert={open ? undefined : ''}>
      <div><div {...inside} hidden={still && !open}>{children}</div></div>
    </div>
  );
}
