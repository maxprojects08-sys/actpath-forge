import React from 'react';

// Every picture is drawn on a grid of 64 by 64, in the manner of the safety signs: solid shapes, one idea, no thin lines.
// It takes the sign's ink from `currentColor`, and `hole` cuts the colour of the sign's ground into it.
const hole = 'var(--ground)';
const line = (width) => ({ fill: 'none', stroke: 'currentColor', strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' });
const cut = (width) => ({ ...line(width), stroke: hole });

/** A person as on the signs: a head, a gap, and the shoulders. `x` is the middle, `y` the top of the head, `r` its radius. */
const Person = ({ x, y, r, ...rest }) => (
  <g {...rest}>
    <circle cx={x} cy={y + r} r={r} />
    <path d={`M${x - 1.9 * r} ${y + 5.2 * r}v${-0.9 * r}a${1.9 * r} ${1.9 * r} 0 0 1 ${3.8 * r} 0v${0.9 * r}z`} />
  </g>
);
/** The bars of the I keep the letters from reading as "Al". */
const LETTERS = 'M14.6 10h11L39 54H29.2l-2.5-9H13.4l-2.5 9H1.5zM20 20.5 15.7 36.5h8.7zM43 10h19v8h-5v28h5v8H43v-8h5V18h-5z';
const Euro = (props) => <path d="M22 9.5A13 13 0 1 0 22 28.5M1 15.5h15M1 22.5h15" {...line(5.5)} strokeLinecap="butt" {...props} />;
const star = (x, y, r) => `M${Array.from({ length: 10 }, (_, i) => { const a = (Math.PI * i) / 5 - Math.PI / 2; const d = i % 2 ? r * 0.42 : r; return `${(x + d * Math.cos(a)).toFixed(1)} ${(y + d * Math.sin(a)).toFixed(1)}`; }).join('L')}z`;

export const PICTURES = {
  ai: <path d={LETTERS} />,
  // A support agent whose mood is read
  mood: (
    <>
      <circle cx="32" cy="30" r="23" {...line(5.5)} /><path d="M10.5 24a23 23 0 0 1 43 0" {...line(8)} strokeLinecap="butt" />
      <rect x="0" y="22" width="11" height="19" rx="4" /><rect x="53" y="22" width="11" height="19" rx="4" />
      <path d="M58.5 39c0 12-6 18.5-18 19" {...line(4.5)} /><circle cx="38" cy="58" r="5" />
      <circle cx="23.5" cy="27" r="4" /><circle cx="40.5" cy="27" r="4" /><path d="M21 43c4-9 18-9 22 0" {...line(5)} />
    </>
  ),
  // People in an order
  ranking: [[1, 40], [23, 29], [45, 18]].map(([y, width]) => (
    <g key={y}><Person x={9} y={y} r={3.5} /><rect x="22" y={y + 4.5} width={width} height="10" rx="1.5" /></g>
  )),
  // An agent that hands work to people
  assign: (
    <>
      <rect x="19" y="5" width="26" height="19" rx="5" /><path d="M32 6V1.5" {...line(4)} />
      <circle cx="26.5" cy="14.5" r="2.9" fill={hole} /><circle cx="37.5" cy="14.5" r="2.9" fill={hole} />
      <path d="M32 24v8M9.5 36.5V32h45v4.5M32 32v4.5" {...line(3.6)} strokeLinecap="butt" />
      {[9.5, 32, 54.5].map((x) => <Person key={x} x={x} y={39.5} r={4.6} />)}
    </>
  ),
  // An application with a tick
  shortlist: (
    <>
      <path d="M13 1h26l14 14v44a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4z" /><path d="M39 1v14h14z" fill={hole} /><path d="M42 5.5 48.5 12H42z" />
      <Person x={22} y={11} r={4.3} fill={hole} /><path d="M36 25h9M36 32h9" {...cut(3.6)} strokeLinecap="butt" />
      <path d="m19 47 8 8 17-16" {...cut(5.5)} strokeLinecap="butt" strokeLinejoin="miter" />
    </>
  ),
  loan: (
    <>
      <rect x="1" y="13" width="62" height="38" rx="4" /><circle cx="32" cy="32" r="14.5" fill={hole} />
      <g transform="translate(23.5 22.7) scale(.49)"><Euro strokeWidth="7.5" /></g>
      <circle cx="9.5" cy="32" r="3" fill={hole} /><circle cx="54.5" cy="32" r="3" fill={hole} />
    </>
  ),
  card: (
    <>
      <rect x="1" y="11" width="62" height="42" rx="5" /><path d="M1 24.5h62" {...cut(7)} strokeLinecap="butt" />
      <path d="M9 42h16" {...cut(5)} strokeLinecap="butt" /><circle cx="49" cy="42" r="5" fill={hole} />
    </>
  ),
  // It says that it is an AI
  chatbot: (
    <>
      <path d="M9 3h46a7 7 0 0 1 7 7v31a7 7 0 0 1-7 7H33L18 62V48H9a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7z" />
      <path d={LETTERS} transform="translate(12.3 6) scale(.61)" fill={hole} />
    </>
  ),
  // Many lines become one
  summary: <><path d="M4 5.5h56M4 15h56M4 24.5h56M4 34h34" {...line(5)} strokeLinecap="butt" /><path d="M22 41h20L32 50.5z" /><rect x="4" y="54" width="56" height="9" /></>,
  search: (
    <>
      <path d="M6 1h26l12 12v13a19 19 0 0 0-24 29H6a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4z" /><path d="M9 14h20M9 23h16M9 32h9" {...cut(4)} strokeLinecap="butt" />
      <circle cx="37" cy="41" r="13" {...line(6)} /><path d="m47 51 11 11" {...line(8)} />
    </>
  ),
  // Faces from everywhere
  faces: [[1, 1], [34, 1], [1, 34], [34, 34]].map(([x, y]) => (
    <g key={`${x}${y}`}><rect x={x} y={y} width="29" height="29" rx="3" /><Person x={x + 14.5} y={y + 5} r={4.7} fill={hole} /></g>
  )),
  camera: (
    <>
      <path d="M1 3h7v24H1z" /><path d="M8 11h10v7H8z" /><path d="m17.5 7.5 34-6 4.5 18-33 9z" strokeWidth="3" stroke="currentColor" strokeLinejoin="round" />
      <path d="m48 21 7 9 7-3-4.5-9z" /><Person x={32} y={35} r={5.6} /><path d="M12 44v-6h7M52 44v-6h-7M12 56v6h5M52 56v6h-5" {...line(3.6)} strokeLinecap="butt" strokeLinejoin="miter" />
    </>
  ),
  finger: (
    <path d="M10 22a25 25 0 0 1 44 0M7 40c2-3 2.5-6 2.5-9M18 53c4-7 5-13 5-20a9.5 9.5 0 0 1 19 0c0 10-1.5 18-6 27M12 47c3.5-5 4-10 4-16a16.5 16.5 0 0 1 33 0c0 9-.5 16-3 24M32.5 32c0 11-1.5 19-6.5 28M56.5 32c.3 6 0 10-.8 15" {...line(4.2)} />
  ),
  school: (
    <>
      <path d="M32 7 1 22l31 15 31-15z" strokeLinejoin="round" /><path d="M13 33v13c0 5 8.5 10 19 10s19-5 19-10V33l-19 9.3z" /><path d="M58 25v20" {...line(4)} /><circle cx="58" cy="48.5" r="4.5" />
    </>
  ),
  benefit: (
    <>
      <circle cx="33" cy="15" r="14" /><g transform="translate(25.3 6.2) scale(.46)"><Euro {...cut(7)} strokeLinecap="butt" /></g>
      <path d="M1 36h10v26H1z" /><path d="M14 39c6-4 11-3 16 1h11a4 4 0 0 1 0 8H29" {...line(5)} /><path d="M14 38v19c7 5 15 6 22 5 9-2 18-8 26-17 2-3-2-7-6-4l-12 9H29l-3-8z" />
    </>
  ),
  insurance: <><path d="M32 3C15 3 3 15 1.5 32c5-5 12-5 16 0 4-5 10.5-5.5 14.5-1 4-4.5 10.5-4 14.5 1 4-5 11-5 16 0C61 15 49 3 32 3z" /><path d="M32 1v3M32 32v22a6.5 6.5 0 0 0 13 0" {...line(5)} /></>,
  emergency: (
    <>
      <path d="M16 2 4 9c-3 24 22 53 47 53l9-10-13-12-9 5c-8-4-13-10-16-18l7-8z" strokeLinejoin="round" stroke="currentColor" strokeWidth="2" />
      <path d="M43 1h9v8h8v9h-8v8h-9v-8h-8V9h8z" />
    </>
  ),
  police: (
    <>
      <circle cx="16" cy="41" r="12" {...line(7)} /><circle cx="48" cy="41" r="12" {...line(7)} />
      <rect x="11" y="16" width="10" height="13" rx="2" /><rect x="43" y="16" width="10" height="13" rx="2" />
      <path d="M18 14c3-9 25-9 28 0" {...line(4.5)} strokeDasharray="7 5.5" strokeLinecap="butt" />
    </>
  ),
  border: (
    <>
      <path d="M14 1h38a4 4 0 0 1 4 4v54a4 4 0 0 1-4 4H14a6 6 0 0 1-6-6V7a6 6 0 0 1 6-6z" />
      <circle cx="33" cy="25" r="12.5" {...cut(3.6)} /><path d="M20.5 25h25M33 12.5c-8 8-8 17 0 25M33 12.5c8 8 8 17 0 25" {...cut(3)} /><path d="M21 50h24" {...cut(5)} strokeLinecap="butt" />
    </>
  ),
  court: (
    <>
      <path d="M32 3v53M8 14h48" {...line(5)} strokeLinecap="butt" /><circle cx="32" cy="6" r="5" /><path d="M17 57h30v6H17z" />
      <path d="M12 16 3 38M12 16l9 22M52 16l-9 22M52 16l9 22" {...line(3)} /><path d="M0 37h24c0 7-5 11-12 11S0 44 0 37zM40 37h24c0 7-5 11-12 11s-12-4-12-11z" />
    </>
  ),
  vote: <><path d="M20 1h24v27H20z" /><path d="m25.5 13 5 5 8.5-9" {...cut(4.5)} strokeLinecap="butt" strokeLinejoin="miter" /><path d="M2 33h12v-6h3v6h30v-6h3v6h12v30H2z" /><path d="M15 41h34" {...cut(4.5)} strokeLinecap="butt" /></>,
  grid: <path d="M32 2 12 62M32 2l20 60M23.5 28 45 45M40.5 28 19 45M27 17h10M8 17h48M4 30h56M18 45h28" {...line(4.2)} strokeLinecap="butt" />,
  machine: (
    <>
      <path d="M27 1h10l2 8.5 5.5 2.3L52 7.2l7 7-4.6 7.5L56.5 27l7.5 2v9l-8 2.2-2.1 5.2 4.3 7.4-6.8 7-7.7-4.5-5.3 2.2L36.5 63h-9.3l-2-7.7-5.3-2.2-7.6 4.5-6.8-7 4.3-7.3L7.7 38 0 36v-9l7.8-2 2.1-5.3-4.6-7.5 7-7 7.5 4.6L25 9.5z" />
      <circle cx="32" cy="32" r="10.5" fill={hole} />
    </>
  ),
  puppet: (
    <>
      <path d="M8 4h48" {...line(6.5)} strokeLinecap="butt" /><path d="M13 5v27M51 5v27M32 5v14" {...line(2.8)} />
      <circle cx="32" cy="24" r="6.5" /><path d="M13 33l12 3h14l12-3M25 36v25M39 36v25" {...line(6)} /><path d="M24 34h16v18H24z" />
    </>
  ),
  hook: (
    <>
      <circle cx="42" cy="7" r="5" {...line(4.5)} /><path d="M42 13v30a15.5 15.5 0 0 1-31 0v-4" {...line(6)} strokeLinecap="butt" /><path d="M3 43 11.5 26 22 40z" />
      <Person x={26.5} y={20} r={4.3} />
    </>
  ),
  score: <><path d={star(11, 14, 10)} /><path d={star(32, 11, 12)} /><path d={star(53, 14, 10)} /><Person x={32} y={27} r={7.1} /></>,
  picture: (
    <>
      <path d="M5 6h54a4 4 0 0 1 4 4v44a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" /><path d="M8 13h48v38H8z" fill={hole} />
      <path d="m8 51 15-23 11 15 7-8 15 16z" /><circle cx="45" cy="23" r="5.5" />
    </>
  ),
  mask: (
    <>
      <path d="M4 8c8 4 20 4 28 0v52C14 58 4 42 4 8z" /><path d="M32 8c8 4 20 4 28 0 0 34-10 50-28 52z" {...line(4.5)} />
      <path d="M11 27c3-4 9-4 12 0" {...cut(4)} /><path d="M41 27c3-4 9-4 12 0" {...line(4)} /><path d="M20 43c3 4 7 5.5 12 5.5" {...cut(4)} /><path d="M32 48.5c5 0 9-1.5 12-5.5" {...line(4)} />
    </>
  ),
  model: (
    <>
      <rect x="11" y="11" width="42" height="42" rx="4" /><path d="M20 11V1M32 11V1M44 11V1M20 63V53M32 63V53M44 63V53M11 20H1M11 32H1M11 44H1M63 20H53M63 32H53M63 44H53" {...line(4.5)} strokeLinecap="butt" />
      <path d={LETTERS} transform="translate(16.8 16.8) scale(.475)" fill={hole} />
    </>
  ),
  page: <><path d="M13 1h26l14 14v44a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4z" /><path d="M39 1v14h14z" fill={hole} /><path d="M42 5.5 48.5 12H42z" /><path d="M18 27h26M18 37h26M18 47h17" {...cut(4.5)} strokeLinecap="butt" /></>,
  pencil: <><path d="M46 3a5 5 0 0 1 7 0l8 8a5 5 0 0 1 0 7l-6 6-15-15z" /><path d="m36 13 15 15-29 29-18 4 3-18z" /></>,
  question: <><path d="M19 21c0-9 6-15 14-15s14 6 14 13c0 11-13 11-13 23" {...line(9)} strokeLinecap="butt" /><circle cx="34" cy="56" r="6" /></>,
  scan: <><path d="M3 18V3h15M46 3h15v15M61 46v15H46M18 61H3V46" {...line(6)} strokeLinecap="butt" strokeLinejoin="miter" /><path d="M14 20h36M14 32h36M14 44h22" {...line(6)} strokeLinecap="butt" /></>,
};
