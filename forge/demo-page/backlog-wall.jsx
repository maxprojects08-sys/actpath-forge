import React, { useCallback, useRef, useState } from 'react';
import { displayLabel } from '../src/frontend/components/model.js';
import { groupOf, GROUPS, headline, tally } from '../src/frontend/features/xrayModel.js';
import { BACKLOG } from './backlog.js';
import { calm } from './moving.js';
import { frontOf, useReadingLine } from './reading-line.js';
import { levelOf, pictureOf, Sign } from './signs.jsx';
import { invoke } from './stand-ins/forge-bridge.js';

const NOT_STARTED = { candidates: null, checking: [], results: {} };

/** The app's X-ray asks its own resolvers. This listens to the answers, so that the backlog beside it can show them too. */
export function useOverheard() {
  const [heard, setHeard] = useState(NOT_STARTED);
  const listen = useCallback(async (name, payload) => {
    const keys = name === 'xrayCheck' ? payload.keys : [];
    if (name === 'xrayStart') { setHeard(NOT_STARTED); showWall(); } else setHeard((now) => ({ ...now, checking: [...now.checking, ...keys] }));
    const reply = await invoke(name, payload);
    setHeard((now) => ({
      candidates: name === 'xrayStart' ? (reply?.candidates ?? []).map(({ key }) => key) : now.candidates,
      checking: now.checking.filter((key) => !keys.includes(key)),
      results: { ...now.results, ...Object.fromEntries((name === 'xrayCheck' ? reply?.results ?? [] : []).filter(({ outcome }) => !['busy', 'failed'].includes(outcome)).map((result) => [result.key, result])) },
    }));
    return reply;
  }, []);
  return [heard, listen];
}

/** On a small screen the app's card is below the backlog. When it starts the X-ray again, go back to where the signs will light up. */
function showWall() {
  if (!window.matchMedia('(max-width: 1099px)').matches) return;
  // The card gets shorter with the same click, and the window moves with that first.
  requestAnimationFrame(() => document.querySelector('.wall')?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }));
}

/** What the X-ray found, in the words of its card, once every ticket that could involve AI has its answer. */
export function outcomeOf({ candidates, results }) {
  return candidates?.length && candidates.every((key) => results[key]) ? headline(tally(Object.values(results)), true) : null;
}
/** The same for a screen reader, which also hears that the X-ray has started. */
export const progressOf = (heard) => outcomeOf(heard) ?? (heard.candidates ? `Checking ${heard.candidates.length} tickets…` : null);

/** The sign of a ticket: none before the X-ray and where it found no AI. */
function signOf(key, { candidates, checking, results }) {
  if (BACKLOG.findIndex((item) => item.key === key) > frontOf({ candidates, checking, results })) return { state: 'unread' };
  const result = results[key];
  if (!result) return { state: checking.includes(key) ? 'checking' : candidates.includes(key) ? 'waiting' : 'passed' };
  if (result.outcome === 'question') return { state: 'found', level: 'open', picture: 'question' };
  if (result.outcome === 'general') return { state: 'passed', level: 'minimal' };
  if (result.outcome !== 'finding') return { state: 'passed' };
  const level = levelOf(displayLabel(result.label, result.plainLabel));
  return { state: 'found', level, picture: pictureOf([result.quote?.provision ?? ''], level) };
}

/** The tickets of the example backlog, each with its sign once the X-ray has read it. The name of a sign is that of its tile in the card. */
export function BacklogWall({ heard, onMove }) {
  const list = useRef(null);
  useReadingLine(list, frontOf(heard), onMove);
  return (
    <ul className="wall" ref={list}>
      {BACKLOG.map(({ id, key, summary }) => {
        const { state, level, picture } = signOf(key, heard);
        const sign = level && GROUPS.find(({ id: group }) => group === groupOf(heard.results[key]))?.name;
        return (
          <li key={id} data-state={state}>
            <a href={`#${id}`}>{level ? <Sign level={level} picture={picture ?? 'ai'} /> : <span className="no-sign" />}<span className="title"><span className="hidden">{key} {sign ? `${sign}: ` : ''}</span>{summary}</span></a>
          </li>
        );
      })}
    </ul>
  );
}
