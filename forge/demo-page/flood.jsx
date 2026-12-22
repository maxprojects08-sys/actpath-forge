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
 * A picture of the stand as it looks with the colour `level`. It is a closed shadow root, so nothing in it can be found,
 * focused or pressed.
 */
function pictureOf(stand, level) {
  const picture = Object.assign(document.createElement('div'), { className: 'picture' });
  const page = Object.assign(document.createElement('div'), { className: 'page pictured' });
  page.dataset.level = level;
  page.append(stand.cloneNode(true));
  const root = picture.attachShadow({ mode: 'closed' });
  root.adoptedStyleSheets = [pageRules()];
  root.append(page);
  return picture;
}

/** Everything but a circle, as a path with a hole. So many corners look round. */
const around = (x, y, radius) => `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${Array.from({ length: 91 }, (_, i) => {
  const angle = (i * Math.PI) / 45;
  return `${(x + radius * Math.cos(angle)).toFixed(1)}px ${(y + radius * Math.sin(angle)).toFixed(1)}px`;
}).join(', ')})`;

/**
 * The colour of a new verdict spreads over the stand from the point `from`. The stand has its new colour at once. What
 * spreads is a hole in a picture of it in the old colour, so every letter and button changes just when the edge passes.
 */
export function spread(stand, moving, { level, from }) {
  const area = stand.getBoundingClientRect();
  const [x, y] = [from.x - area.left, from.y - area.top];
  const farthest = Math.hypot(Math.max(x, area.width - x), Math.max(y, area.height - y));
  const picture = moving.appendChild(pictureOf(stand, level));
  run(picture.animate({ clipPath: [around(x, y, 0), around(x, y, farthest)] }, { duration: 460, easing: 'cubic-bezier(.35, 0, .25, 1)', fill: 'both' }), () => picture.remove());
}
/** Reads the style rules ahead, so that the first click does not have to wait for it. */
export const prepare = () => { pageRules(); };
