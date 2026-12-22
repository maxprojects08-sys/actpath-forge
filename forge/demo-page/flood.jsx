import { run } from './moving.js';

let rules;
/** Every style rule of the page once more, for the inside of a picture. */
function pageRules() {
  if (!rules) {
    rules = new CSSStyleSheet();
    rules.replaceSync([...document.styleSheets].flatMap(({ cssRules }) => [...cssRules]).map(({ cssText }) => cssText).join('\n'));
  }
  return rules;
}

/**
 * A picture of the stand as it looks with the colour `level`, and with `plain` before anything in the ticket is marked. It
 * is a closed shadow root, so nothing in it can be found, focused or pressed.
 */
function pictureOf(stand, level, plain) {
  const picture = Object.assign(document.createElement('div'), { className: 'picture' });
  const page = Object.assign(document.createElement('div'), { className: `page pictured${plain ? ' plain' : ''}` });
  page.dataset.level = level;
  page.append(stand.cloneNode(true));
  const root = picture.attachShadow({ mode: 'closed' });
  root.adoptedStyleSheets = [pageRules()];
  root.append(page);
  return picture;
}

/**
 * Everything but a circle, as a path with a hole. So many corners look round. The path gets to the hole from the corner at
 * the top left on the shortest way, because a trace of that way would be seen inside of the hole.
 */
const around = (x, y, radius) => `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${Array.from({ length: 91 }, (_, i) => {
  const angle = Math.atan2(-y, -x) + (i * Math.PI) / 45;
  return `${(x + radius * Math.cos(angle)).toFixed(1)}px ${(y + radius * Math.sin(angle)).toFixed(1)}px`;
}).join(', ')})`;

/**
 * The colour of a new verdict spreads over the stand from the point `from`. The stand has its new colour at once. What
 * spreads is a hole in a picture of it in the old colour, so every letter and button changes just when the edge passes.
 */
export function spread(stand, moving, { area, level, from, plain }) {
  const [x, y] = [from.x - area.left, from.y - area.top];
  const farthest = Math.hypot(Math.max(x, area.width - x), Math.max(y, area.height - y));
  const picture = moving.appendChild(pictureOf(stand, level, plain));
  run(picture.animate({ clipPath: [around(x, y, 0), around(x, y, farthest)] }, { duration: 460, easing: 'cubic-bezier(.35, 0, .25, 1)', fill: 'both' }), () => picture.remove());
}
/** The lines that are marked in the ticket, in the order in which they are read. */
export function markedLines(stand) {
  const lines = [];
  for (const { left, top, right, bottom } of [...stand.querySelectorAll('.ticket :is(mark, ins):not(mark *)')].flatMap((mark) => [...mark.getClientRects()])) {
    const last = lines.at(-1);
    // Marks that follow each other on the same line are one line of the pen.
    if (last && left > last.left && top < last.bottom && left - last.right < 12) Object.assign(last, { right: right + 3, top: Math.min(last.top, top - 3), bottom: Math.max(last.bottom, bottom + 3) });
    else lines.push({ left: left - 3, top: top - 3, right: right + 3, bottom: bottom + 3 });
  }
  return lines;
}
/** The pen starts when the new colour has reached the text. */
const PEN_WAITS_MS = 170;
/**
 * The words that decided are marked as with a highlighter, line by line from left to right, and new words are underlined.
 * They are marked at once: above the ticket lies a picture of it before that, and the pen cuts the lines out of it.
 */
export function highlight(stand, moving, { area, level, lines, speed, atMost }) {
  const paper = stand.querySelector('.ticket').getBoundingClientRect();
  const corners = (left, top, right, bottom) => [[left, top], [right, top], [right, bottom], [left, bottom], [left, top]];
  const from = corners(paper.left, paper.top, paper.right, paper.bottom);
  const lengths = lines.map(({ left, right }) => right - left);
  const all = lengths.reduce((sum, length) => sum + length, 0);
  // One picture for each moment at which the pen gets to the end of a line.
  const frames = [0, ...lines.map((_, i) => i + 1)].map((done) => ({
    offset: lengths.slice(0, done).reduce((sum, length) => sum + length, 0) / all,
    // The path gets from hole to hole along the edge of the paper.
    clipPath: `polygon(evenodd, ${[...from, ...lines.flatMap(({ left, top, right, bottom }, i) => [[paper.left, top], ...corners(left, top, i < done ? right : left, bottom), [paper.left, top]])]
      .map(([x, y]) => `${(x - area.left).toFixed(1)}px ${(y - area.top).toFixed(1)}px`).join(', ')})`,
  }));
  const picture = moving.appendChild(pictureOf(stand, level, true));
  picture.classList.add('paper');
  run(picture.animate(frames, { delay: PEN_WAITS_MS, duration: Math.min(all / speed, atMost), easing: 'cubic-bezier(.4, 0, .4, 1)', fill: 'both' }), () => picture.remove());
}
