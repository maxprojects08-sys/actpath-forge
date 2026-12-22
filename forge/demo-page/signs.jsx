import React from 'react';
import { BESIDE_THE_BAR, PICTURES } from './pictures.jsx';

export const [INK, WHITE, RED, YELLOW, BLUE, GREEN] = ['#1b1b1d', '#fff', '#c4161c', '#ffcb1f', '#0057b8', '#1f8048'];

/**
 * The signs of this page. Shape and colour are those of the EU's safety signs at work (Directive 92/58/EEC, Annex II): a
 * red ring with a diagonal line forbids, a yellow triangle warns, a blue disc says what you must do, a green square shows
 * the safe way. `open` is ours: a sign that is not decided yet. Its `cover` is only seen while the ring draws itself. `place` is where the picture goes, as [x, y, size] on the
 * sign's own 100 by 100, and `over` is drawn on top of it. The class names are for the large sign, which is put up part by part (result.css).
 */
const SIGNS = {
  prohibited: {
    under: <><circle cx="50" cy="50" r="49" fill={WHITE} /><circle cx="50" cy="50" r="41.8" fill="none" stroke={RED} strokeWidth="9.4" /></>,
    place: [20.5, 20.5, 59], ink: INK, ground: WHITE,
    over: <path className="bar" d="M20.7 20.7 79.3 79.3" pathLength="1" stroke={RED} strokeWidth="7.5" />,
  },
  high: {
    under: (
      <>
        <path d="M50 8.5 94.5 86H5.5z" fill={WHITE} stroke={WHITE} strokeWidth="10.5" strokeLinejoin="round" />
        <path d="M50 8.5 94.5 86H5.5z" fill={YELLOW} stroke={INK} strokeWidth="5.5" strokeLinejoin="round" />
      </>
    ),
    place: [30.5, 40, 39], ink: INK, ground: YELLOW,
  },
  transparency: {
    under: <><circle cx="50" cy="50" r="49" fill={WHITE} /><circle cx="50" cy="50" r="46.5" fill={BLUE} /></>,
    place: [16, 16, 68], ink: WHITE, ground: BLUE,
  },
  minimal: {
    under: <><rect x="4.5" y="4.5" width="91" height="91" rx="7" fill={WHITE} /><rect x="7" y="7" width="86" height="86" rx="4.5" fill={GREEN} /></>,
    place: [16.5, 16.5, 67], ink: WHITE, ground: GREEN,
  },
  // For a use that another law forbids: the sign "no entry", which needs no picture.
  stop: { under: <><circle cx="50" cy="50" r="49" fill={WHITE} /><circle cx="50" cy="50" r="46.5" fill={RED} /></>, over: <rect className="slot" x="17.5" y="41" width="65" height="18" rx="1.5" fill={WHITE} /> },
  open: {
    under: <><circle cx="50" cy="50" r="49" fill={WHITE} /><circle className="undecided" cx="50" cy="50" r="44" fill="none" stroke={INK} strokeWidth="4.5" strokeDasharray="11.43 7" /><path className="cover" d="M50 6a44 44 0 0 1 0 88a44 44 0 0 1 0-88" fill="none" strokeWidth="6" pathLength="1" /></>,
    place: [21, 21, 58], ink: INK, ground: WHITE,
  },
};

/** The triangle has the least room, so there every picture gets its own place: as large as the sides allow, with the same air to each. */
const ON_TRIANGLE = {
  ai: [30.5, 47, 39], mood: [30, 40, 39.5], ranking: [26.8, 34.4, 46.4], assign: [26.5, 34, 47], shortlist: [31.3, 41.7, 39.2], loan: [30.5, 46, 39], score: [21.8, 27, 56.5],
  finger: [29, 39, 42], camera: [28, 36.5, 44], school: [29.5, 43, 41.5], benefit: [26.5, 33, 47.5], insurance: [29.5, 39, 41], emergency: [32.5, 43.5, 37],
  police: [24.3, 31, 51.5], border: [31, 42.5, 38], court: [30.5, 41.5, 38.5], vote: [28, 36.5, 44], grid: [29.5, 38.5, 41.5], machine: [30.5, 41, 39],
};

/** The sign of each verdict label. A model provider's duties are things to do, so they get the blue disc too. */
const LEVELS = {
  PROHIBITED: 'prohibited', 'POSSIBLY PROHIBITED': 'prohibited', 'HIGH-RISK': 'high', TRANSPARENCY: 'transparency', GPAI: 'transparency',
  MINIMAL: 'minimal', 'NOT HIGH-RISK': 'minimal',
};
export const levelOf = (label) => LEVELS[label] ?? 'open';

/** The picture for what a provision is about: the first line that fits the start of its name. */
const SUBJECTS = [
  ['Article 5(1)(a)', 'puppet'], ['Article 5(1)(ba)', 'mask'], ['Article 5(1)(bb)', 'mask'], ['Article 5(1)(b)', 'hook'], ['Article 5(1)(c)', 'score'], ['Article 5(1)(d)', 'police'],
  ['Article 5(1)(e)', 'faces'], ['Article 5(1)(f)', 'mood'], ['Article 5(1)(g)', 'finger'], ['Article 5(1)(h)', 'camera'],
  ['Annex III point 1(a)', 'camera'], ['Annex III point 1(b)', 'finger'], ['Annex III point 1(c)', 'mood'], ['Annex III point 1', 'finger'], ['Annex III point 2', 'grid'], ['Annex III point 3', 'school'],
  ['Annex III point 4(a)', 'ranking'], ['Annex III point 4', 'assign'], ['Annex III point 5(a)', 'benefit'], ['Annex III point 5(b)', 'loan'], ['Annex III point 5(c)', 'insurance'],
  ['Annex III point 5(d)', 'emergency'], ['Annex III point 6', 'police'], ['Annex III point 7', 'border'], ['Annex III point 8(b)', 'vote'], ['Annex III point 8', 'court'],
  ['Article 6(1)', 'machine'], ['Article 50(1)', 'chatbot'], ['Article 50(2)', 'picture'], ['Article 50(3)', 'mood'], ['Article 50(4)', 'mask'], ['Article 53', 'model'],
];
const subjectOf = (provision) => SUBJECTS.find(([start]) => provision?.startsWith(start))?.[1] ?? 'ai';
/** The articles that lead to each sign: a verdict can quote words for more than one, and the picture has to be about its own. */
const DECIDED_BY = { prohibited: /^Article 5\(/, high: /^(?:Annex III|Article 6)/, transparency: /^Article 5[03]/ };
export function pictureOf(provisions, level) {
  const own = provisions.find((provision) => DECIDED_BY[level]?.test(provision));
  return subjectOf(own ?? (level === 'open' ? provisions[0] : null));
}

/** A sign is a picture of a word that stands next to it, so a screen reader skips it. */
export function Sign({ level = 'open', picture = 'ai', className = '' }) {
  const { under, place, ink, ground, over } = SIGNS[level];
  const [x, y, size] = (level === 'high' && ON_TRIANGLE[picture]) || place || [];
  return (
    <svg className={`sign ${className}`.trim()} data-sign={level} viewBox="0 0 100 100" aria-hidden="true">
      <g className="plate">{under}</g>
      {place ? <g className="subject"><g transform={`translate(${x} ${y}) scale(${size / 64})`} fill="currentColor" style={{ color: ink, '--ground': ground }}>{(level === 'prohibited' && BESIDE_THE_BAR[picture]) || PICTURES[picture]}</g></g> : null}
      {over}
    </svg>
  );
}
