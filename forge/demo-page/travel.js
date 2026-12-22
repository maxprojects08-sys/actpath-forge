import { run } from './moving.js';

/** The large sign, or the copy of it that is still on its way: the last one, as a plate that is turned over has two sides. */
const largeIn = (stand) => stand.querySelector('.moving .arriving:last-of-type') ?? stand.querySelector('.verdict .large');
/** The small sign of a ticket: on the board, or in the backlog of the X-ray. */
const smallOf = (stand, id) => stand.querySelector(`a[href="#${id}"] .sign`);
const inBefore = (stand) => stand.querySelector('.moved .sign');

/** A sign as the visitor sees it: what it shows, and where its middle is in the window. Null when it is out of sight. */
function seen(sign) {
  const { left, top, right, bottom, width } = sign?.getBoundingClientRect() ?? {};
  if (!width || bottom < 0 || right < 0 || top > window.innerHeight || left > window.innerWidth) return null;
  // Only a large sign has screws.
  const look = [...sign.children].filter((part) => !part.matches('.screws')).map((part) => part.outerHTML).join('');
  return { sign, look, x: (left + right) / 2, y: (top + bottom) / 2, size: width };
}

const between = (a, b, t) => a + (b - a) * t;
const soon = (t) => 1 - (1 - t) ** 2.4;
const later = (t) => (t * t * (3 - 2 * t)) ** 0.8;
/** On a large screen the words stand under the large sign, and the straight way to the board leads past them. */
const wordsBelow = () => window.matchMedia('(min-width: 1100px)').matches;
const STEPS = 16;
/**
 * The way of a sign from one place to another, for a sign that is drawn at `at`. The one that arrives goes along the board
 * first and then up, and the one that leaves goes down first, so neither crosses the words beside the large sign. On a large
 * screen both go straight. On the way a sign is a little nearer to the visitor, like a plate that someone takes off one hook
 * and hangs on another. With `turn` it is turned over meanwhile.
 */
function way(at, from, to, { leaves, turn: [start, end] = [0, 0] }) {
  const [across, down] = wordsBelow() ? [later, later] : leaves ? [later, soon] : [soon, later];
  const grow = leaves ? soon : later;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const x = between(from.x, to.x, across(t)) - at.x;
    const y = between(from.y, to.y, down(t)) - at.y;
    const size = (between(from.size, to.size, grow(t)) / at.size) * (1 + 0.1 * Math.sin(Math.PI * later(t)));
    const angle = between(start, end, later(t));
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) perspective(${(at.size * 6).toFixed()}px) scale(${size.toFixed(3)}) rotateY(${angle.toFixed(1)}deg)`, opacity: Math.abs(angle) > 90 ? 0 : 1 };
  });
}

/** The signs that matter for a change to the ticket `next`, as they are just before it. */
export const signsBefore = (stand, { next, clicked }) => ({
  large: seen(largeIn(stand)),
  others: [stand.querySelector('.moving .leaving'), inBefore(stand), smallOf(stand, next)].map(seen).filter(Boolean),
  pressed: seen(smallOf(stand, next)) ?? seen(clicked),
});

/** Takes the signs from where they were to where they are now. Returns the place that the new large one came from. */
export function travel(stand, moving, before, { area, last, next }) {
  const large = seen(largeIn(stand));
  const home = [inBefore(stand), smallOf(stand, last)].map(seen).find((sign) => sign && sign.look === before.large?.look);
  if (large?.look === before.large?.look) return null;
  /** Lets a copy of a sign go its way above the page, and hides `meanwhile` the one that it stands for. */
  const go = ({ sign }, from, to, meanwhile, options) => {
    const at = from.size > to.size ? from : to;
    const copy = moving.appendChild(sign.cloneNode(true));
    copy.setAttribute('class', `sign ${options.leaves ? 'leaving' : 'arriving'}`);
    copy.style.cssText = `left: ${at.x - at.size / 2 - area.left}px; top: ${at.y - at.size / 2 - area.top}px; width: ${at.size}px`;
    // A new sign without a place of its own appears behind the one that is taken away.
    if (options.behind) copy.classList.add('behind');
    meanwhile?.sign.classList.add('away');
    run(copy.animate(way(at, from, to, options), { duration: 380, fill: 'both' }), () => { copy.remove(); meanwhile?.sign.classList.remove('away'); });
  };
  // A sign that shows something else than before is the other side of a plate: of the large one itself when its ticket was decided.
  const from = before.others.find(({ look }) => look === large?.look) ?? (last !== next ? before.pressed : home ? null : before.large ?? before.pressed);
  if (before.large && from !== before.large) go(before.large, before.large, home ?? { ...before.large, size: 0 }, home, { leaves: true });
  if (large && from && from.look !== large.look) {
    go(from, from, large, null, { turn: [0, -180] });
    go(large, from, large, large, { turn: [180, 0] });
  } else if (large) go(large, from ?? { ...large, size: large.size * 0.5 }, large, large, { behind: !from });
  return from;
}
