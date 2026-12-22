import React from 'react';

// Every picture is drawn on a grid of 64 by 64, in the manner of the safety signs: solid shapes, one idea, no thin lines.
// It takes the sign's ink from `currentColor`, and `hole` cuts the colour of the sign's ground into it. A prohibition sign
// lays its bar from the upper left to the lower right, so what a banned use is about stands beside that line. `fine` marks
// what the smallest signs leave out.
const hole = 'var(--ground)';
const line = (width = 6) => ({ fill: 'none', stroke: 'currentColor', strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' });
const cut = (width = 4) => ({ ...line(width), stroke: hole });

/** A person as on the signs: a head, a gap, and shoulders. `x` is the middle, `y` the top of the head, `r` its radius. */
const Person = ({ x, y, r, ...rest }) => (
  <g {...rest}>
    <circle cx={x} cy={y + r} r={r} />
    <path d={`M${x - 2.1 * r} ${y + 4.8 * r}v${-0.9 * r}a${1.4 * r} ${1.4 * r} 0 0 1 ${1.4 * r} ${-1.4 * r}h${1.4 * r}a${1.4 * r} ${1.4 * r} 0 0 1 ${1.4 * r} ${1.4 * r}v${0.9 * r}z`} />
  </g>
);
/** The bars of the I keep the letters from reading as "Al". */
const LETTERS = 'M14.6 10h11L39 54H29.2l-2.5-9H13.4l-2.5 9H1.5zM20 20.5 15.7 36.5h8.7zM43 10h19v8h-5v28h5v8H43v-8h5V18h-5z';
/** A sheet of paper with its corner folded. */
const PAGE = 'M12 1h23.5v13.5a4 4 0 0 0 4 4H53V59a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4zM39.5 2.5l12 12h-12z';
/** `x` and `y` are the middle of its arc, `r` the radius: the bars stand out to the left. */
const Euro = ({ x, y, r }) => (
  <>
    <path d={`M${x + 0.66 * r} ${y - 0.75 * r}a${r} ${r} 0 1 0 0 ${1.5 * r}`} {...cut(r / 2)} strokeLinecap="butt" />
    <path d={`M${x - 1.5 * r} ${y - 0.3 * r}h${1.6 * r}M${x - 1.5 * r} ${y + 0.3 * r}h${1.6 * r}`} {...cut(r / 3)} strokeLinecap="butt" />
  </>
);
const CAMERA = (
  <>
    <path d="M41 5h14" {...line(5)} /><path d="M48 6v8" {...line()} strokeLinecap="butt" />
    <g transform="rotate(-27 50 20)"><rect x="41.5" y="12.5" width="20.5" height="15" rx="3" /><path d="M34.5 14.5h5v11h-5z" /></g>
  </>
);
const CUFF = <><circle r="10.5" {...line()} /><rect x="4.5" y="-9.5" width="9.5" height="19" rx="2.5" /><circle cx="9.5" r="2.3" fill={hole} /></>;
const star = (x, y, r) => `M${Array.from({ length: 10 }, (_, i) => { const a = (Math.PI * i) / 5 - Math.PI / 2; const d = i % 2 ? r * 0.42 : r; return `${(x + d * Math.cos(a)).toFixed(1)} ${(y + d * Math.sin(a)).toFixed(1)}`; }).join('L')}z`;

export const PICTURES = {
  ai: <path d={LETTERS} />,
  // A support agent whose mood is read
  mood: (
    <>
      <circle cx="32" cy="32" r="22" {...line(5.5)} /><path d="M6.5 29a25.7 25.7 0 0 1 51 0" {...line(7.5)} strokeLinecap="butt" />
      <rect x="0" y="22" width="11" height="20" rx="4" /><rect x="53" y="22" width="11" height="20" rx="4" />
      <g className="fine"><path d="M5.5 41c0 10 5 17 14 18.5" {...line(4.5)} /><circle cx="21.5" cy="59.5" r="4.5" /></g>
      <circle cx="19.5" cy="31.5" r="3.7" /><circle cx="44.5" cy="31.5" r="3.7" /><path d="M22.5 43.4c3.5-7.5 15.5-7.5 19 0" {...line(5)} />
    </>
  ),
  // People in an order
  ranking: (
    <>
      <path d="M0 63V51.5a2 2 0 0 1 2-2h19V40a2 2 0 0 1 2-2h18a2 2 0 0 1 2 2v15h19a2 2 0 0 1 2 2v6z" />
      <Person x={32} y={13} r={4.6} /><Person x={9.7} y={24.5} r={4.6} /><Person x={54.3} y={30} r={4.6} />
      <path d="m28.5 48 5-3.5V60" className="fine" {...cut()} strokeLinecap="butt" strokeLinejoin="miter" />
    </>
  ),
  // An agent that hands work to people
  assign: (
    <>
      <rect x="19.5" y="6" width="25" height="18" rx="5" /><circle cx="26.5" cy="15" r="3" fill={hole} /><circle cx="37.5" cy="15" r="3" fill={hole} />
      <path className="fine" d="M32 7V3.5M17.5 13v5M46.5 13v5" {...line(5)} /><path className="fine" d="M32 20v18M10 38v-6.5h44V38" {...line(4.5)} strokeLinecap="butt" />
      {[10, 32, 54].map((x) => <Person key={x} x={x} y={40.5} r={4.6} />)}
    </>
  ),
  // An application with a tick
  shortlist: (
    <>
      <path d={PAGE} />
      <Person x={23} y={10} r={5.5} fill={hole} /><path d="m19 46 8.5 8.5L44 38" {...cut(6)} strokeLinecap="butt" strokeLinejoin="miter" />
    </>
  ),
  loan: (
    <>
      <rect x="0" y="13" width="64" height="38" rx="4" /><Euro x={35} y={32} r={11} />
      <path className="fine" d="M9 32h.01M55 32h.01" {...cut(6)} />
    </>
  ),
  card: (
    <>
      <rect x="0" y="11" width="64" height="42" rx="4" /><path d="M-1 24.5h66" {...cut(7)} strokeLinecap="butt" /><path d="M8 42h18" {...cut(5)} strokeLinecap="butt" />
      <circle cx="50" cy="42" r="5" fill={hole} />
    </>
  ),
  // It says that it is an AI
  chatbot: (
    <>
      <path d="M9 3h46a8 8 0 0 1 8 8v29a8 8 0 0 1-8 8H33L17 62V48H9a8 8 0 0 1-8-8V11a8 8 0 0 1 8-8z" />
      <path d={LETTERS} transform="translate(11.7 5) scale(.64)" fill={hole} />
    </>
  ),
  // Many lines become one
  summary: <><path d="M2 4h60M2 13h60M2 22h60M2 31h33" {...line(5.5)} strokeLinecap="butt" /><path d="M45 28.5h8.5V37H62L49.25 49.5 36.5 37H45z" /><path d="M2 53h60v10.5H2z" /></>,
  search: (
    <>
      <path d="M7 1h26l14 14v36a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4z" /><path d="M11 15h18M11 25h11M11 35h8" {...cut(5)} strokeLinecap="butt" />
      <circle cx="39" cy="38" r="18" fill={hole} /><path d="m48 47 12 12" {...cut(16.5)} />
      <circle cx="39" cy="38" r="11.5" {...line()} /><path d="m48.5 47.5 11 11" {...line(8.5)} />
    </>
  ),
  // Faces from everywhere
  faces: [[5, 5], [34, 5], [5, 34], [34, 34]].map(([x, y]) => <g key={`${x}${y}`}><rect x={x} y={y} width="25" height="25" rx="3" /><Person x={x + 12.5} y={y + 3} r={4.1} fill={hole} /></g>),
  camera: <><g transform="translate(-26.1 -3.2) scale(1.15)">{CAMERA}</g>{[10, 32, 54].map((x) => <Person key={x} x={x} y={40.5} r={4.6} />)}</>,
  finger: (
    <path d="M32 33c-.3 9-2.3 18-7 25.5M18 50c4-7 5.5-13 5.5-21a8.5 8.5 0 0 1 17 0c0 12-1.5 21-6 30.5M11 44.5c3-5 4-10 4-15.5a17 17 0 0 1 34 0c0 10-1 17-4 25M6 34c.5-2 .5-3 .5-5a25.5 25.5 0 0 1 51 0c0 7-.5 11-2 17" {...line(5)} />
  ),
  school: (
    <>
      <path d="M32 6 0 21.5 32 37l32-15.5z" /><path d="M12 32v14.5c0 5 9 10 20 10s20-5 20-10V32l-20 9.7z" /><path d="M59 23v21" {...line(4.5)} /><circle cx="59" cy="47.5" r="4.5" />
    </>
  ),
  benefit: (
    <>
      <circle cx="33" cy="14.5" r="14.5" /><Euro x={35} y={14.5} r={7.5} />
      <path d="M2 36h7a2 2 0 0 1 2 2v23a2 2 0 0 1-2 2H2z" /><path d="M14.5 38.5H25c3 0 5.5 1 7.5 3l2 2H43c4 0 6 3 5 6.2L58.5 41.5c3.5-2.5 6.8 1.5 4.2 4.7C55 55.5 47 61.5 37 62.7c-8 .9-15.5-.5-22.5-4z" />
      <path d="M31 52.5h12.5" {...cut(3.5)} />
    </>
  ),
  insurance: <><path d="M32 4C14 4 2 17 1 34c5-5.5 12.5-5.5 16 0 4-5.5 11-5.5 15 0 4-5.5 11-5.5 15 0 3.5-5.5 11-5.5 16 0C62 17 50 4 32 4z" /><path d="M32 6V2.5M32 30v24.5a6 6 0 0 0 12 0" {...line()} /></>,
  emergency: (
    <>
      <path d="M16 2 4 9c-3 24 22 53 47 53l9-10-13-12-9 5c-8-4-13-10-16-18l7-8z" strokeLinejoin="round" stroke="currentColor" strokeWidth="2" />
      <path d="M41 1h9v8h8v9h-8v8h-9v-8h-8V9h8z" />
    </>
  ),
  police: (
    <>
      <g transform="translate(13.5 47) rotate(-75)">{CUFF}</g><g transform="translate(50.5 47) rotate(-105)">{CUFF}</g>
      <path d="M18 26.5 21 20M29 15.5h6M43 20l3 6.5" {...line(5.5)} />
    </>
  ),
  border: (
    <>
      <rect x="9" y="1" width="46" height="62" rx="4" /><circle cx="32" cy="25" r="13.5" {...cut()} />
      <path d="M18.5 25h27M32 11.5c-8 8-8 19 0 27M32 11.5c8 8 8 19 0 27" {...cut(3.5)} /><path d="M20 51.5h24" {...cut(5)} strokeLinecap="butt" />
    </>
  ),
  court: (
    <>
      <path d="M32 4v55M8 14h48M18 60h28" {...line()} /><path d="M10 16 3 38M10 16l7 22M54 16l-7 22M54 16l7 22" {...line(3.5)} />
      <path d="M-2 37h24a12 11 0 0 1-24 0zM42 37h24a12 11 0 0 1-24 0z" />
    </>
  ),
  vote: (
    <>
      <path d="M20 1h24a2 2 0 0 1 2 2v27H18V3a2 2 0 0 1 2-2z" /><path d="m25 14.5 5.5 5.5 9-10" {...cut(5)} strokeLinecap="butt" strokeLinejoin="miter" />
      <path d="M4 33h56a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V36a3 3 0 0 1 3-3z" /><path d="M13 41.5h38" {...cut(4.5)} strokeLinecap="butt" />
    </>
  ),
  grid: <path d="M12.5 62.5 31 2h2l18.5 60.5M22 32l28 27M42 32 14 59M10.5 24v-7h43v7M3.5 40v-7h57v7" {...line(5)} strokeLinecap="butt" strokeLinejoin="miter" />,
  machine: (
    <>
      <circle cx="32" cy="32" r="24" />{[0, 45, 90, 135].map((turn) => <rect key={turn} x="25" y="0" width="14" height="64" rx="2.5" transform={`rotate(${turn} 32 32)`} />)}
      <circle cx="32" cy="32" r="10.5" fill={hole} />
    </>
  ),
  puppet: (
    <>
      <path d="M15 7h43M36.5 6V2.5" {...line()} /><path d="M18 8v20M55 8v20M36.5 8v8" {...line(3.5)} />
      <circle cx="36.5" cy="19.5" r="6.5" /><path d="M29.5 46V31.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3V46z" />
      <path d="M32.5 32 22 36l-4-7.5M40.5 32 51 36l4-7.5M33 45l-4.5 8.5 3 8M40 45l5 8-3 8.5" {...line()} />
    </>
  ),
  hook: (
    <>
      <circle cx="49" cy="6.5" r="4" {...line(4.5)} /><path d="M49 11v11a10 10 0 0 1-20 0v-4" {...line()} strokeLinecap="butt" /><path d="M26 19V5l12.5 14z" />
      <circle cx="15.5" cy="29.5" r="5.6" /><path d="m14.5 41-2 9" {...line(9)} /><path d="M11.5 50 10 60.5M13.5 50l6 4.5.5 6M15.5 40.5l10 6" {...line(5)} /><path d="M27 45.5V61" {...line(4)} />
    </>
  ),
  score: <><Person x={32} y={1} r={7.7} />{[12.5, 32, 51.5].map((x) => <path key={x} d={star(x, 52, 9.5)} />)}</>,
  picture: (
    <>
      <rect x="0" y="6" width="64" height="52" rx="4" /><path d="M6 12h23v19h29v21H6z" fill={hole} /><path d="M6 53v-1l14-20 10 13 8-8 20 15v1z" />
      <path d={LETTERS} transform="translate(33.7 9) scale(.37)" fill={hole} />
    </>
  ),
  // A portrait that is half somebody else: a deep fake
  mask: (
    <>
      <rect x="9" y="4" width="46" height="56" rx="4" /><path d="M32 9h18v46H32z" fill={hole} />
      <path d="M32 15a8.5 8.5 0 0 0 0 17zM32 37h-3a12 12 0 0 0-12 12v6h15z" fill={hole} /><path d="M32 15a8.5 8.5 0 0 1 0 17zM32 37h3a12 12 0 0 1 12 12v8H32z" />
    </>
  ),
  model: (
    <>
      <rect x="9" y="9" width="46" height="46" rx="4" /><path d="M20 10V0M32 10V0M44 10V0M20 64V54M32 64V54M44 64V54M10 20H0M10 32H0M10 44H0M64 20H54M64 32H54M64 44H54" {...line(5)} strokeLinecap="butt" />
      <path d={LETTERS} transform="translate(14.2 14.2) scale(.56)" fill={hole} />
    </>
  ),
  page: <><path d={PAGE} /><path d="M17 27h27M17 37.5h27M17 48h16" {...cut(5)} strokeLinecap="butt" /></>,
  pencil: <><path d="M44.5 4.5a5 5 0 0 1 7 0l8 8a5 5 0 0 1 0 7L53 26 38 11z" /><path d="m35 14 15 15-29.5 29.5L3 61l2.5-17.5z" /></>,
  question: <><path d="M17.5 21.5C17.5 11 24 5.5 32.5 5.5S47 11 47 19c0 11.5-14 12-14 24" {...line(9)} strokeLinecap="butt" /><circle cx="33" cy="56" r="6" /></>,
};

/** What stands in another order on a prohibition sign, so that the bar runs between the parts and hides none of them. */
export const BESIDE_THE_BAR = {
  camera: <>{CAMERA}<Person x={19.5} y={31.5} r={6} /></>,
  police: <g transform="translate(32 32) rotate(-45)"><g transform="translate(-20.5)">{CUFF}</g><g transform="translate(20.5) rotate(180)">{CUFF}</g><path d="M-7 0H7" {...line(5)} strokeLinecap="butt" /></g>,
  score: (
    <>
      <Person x={19.5} y={31} r={6} />
      <rect x="24" y="6" width="37" height="17" rx="4" />{[32, 42.6, 53.2].map((x) => <path key={x} d={star(x, 14.8, 5.4)} fill={hole} />)}
    </>
  ),
};
