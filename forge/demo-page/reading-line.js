import { useLayoutEffect, useRef } from 'react';
import { BACKLOG } from './backlog.js';
import { calm } from './moving.js';

/** How long the line takes to pass over one work item. */
const PACE_MS = 45;
/** From one sign of an answer to the next, and how long one takes to come down. */
const [NEXT_STAMP_MS, STAMP_MS] = [60, 220];
const STAMP = [{ transform: 'scale(1.9) rotate(-10deg)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }];

/** How far the X-ray has read, as the number of a work item: up to the last one it has asked about, and in the end all of them. */
export function frontOf({ candidates, checking, results }) {
  if (!candidates) return -1;
  return checking.length && !calm() ? BACKLOG.findLastIndex(({ key }) => checking.includes(key) || results[key]) : BACKLOG.length - 1;
}

/** The way of the line over `items`: down a list, or along each row of dots on a small screen. */
function wayOver(items, list) {
  const area = list.getBoundingClientRect();
  const [first, second] = [...list.children].map((item) => item.getBoundingClientRect());
  const at = (x, y, width, height) => ({ transform: `translate(${(x - area.left).toFixed(1)}px, ${(y - area.top).toFixed(1)}px) scale(${width}, ${height})`, opacity: 1 });
  // From one edge of each item to the other. Where the next item is not beside it, the line jumps.
  return items.flatMap((item, i) => {
    const { left, top, right, bottom, width, height } = item.getBoundingClientRect();
    const [from, to] = first.top === second.top ? [at(left, top, 3, height), at(right, top, 3, height)] : [at(left, top, width, 3), at(left, bottom, width, 3)];
    return [{ ...from, offset: i / items.length }, { ...to, offset: (i + 1) / items.length }];
  });
}

/** The dashed ring of a work item stays in its place until the sign has covered it. */
function ringUnder(sign, list) {
  const [area, { left, top, width, height }] = [list.getBoundingClientRect(), sign.getBoundingClientRect()];
  const ring = Object.assign(document.createElement('span'), { className: 'ring' });
  ring.append(Object.assign(document.createElement('span'), { className: 'no-sign' }));
  ring.dataset.state = 'checking';
  ring.style.cssText = `left: ${left - area.left}px; top: ${top - area.top}px; width: ${width}px; height: ${height}px`;
  return ring;
}

/**
 * Shows how the X-ray reads the work items of `list`: a line passes over them up to number `front`, and waits there until
 * the X-ray asks about more. An item changes its look when the line has passed it, and gets its sign like a stamp.
 * `onMove` hears whether the line is moving.
 */
export function useReadingLine(list, front, onMove) {
  // The line set off at item `first` at the time `began`, and goes to the end of item `last`.
  const line = useRef({ first: 0, last: front, began: -Infinity, motion: null });
  const known = useRef(null);
  useLayoutEffect(() => {
    const items = [...list.current.children];
    const signs = items.map((item) => item.querySelector('.sign'));
    // The signs that were there when the visitor came back are not put on again.
    const fresh = known.current ? signs.flatMap((sign, i) => (sign && !known.current.has(sign) ? [i] : [])) : [];
    known.current = new Set(signs);
    const { last, motion } = line.current;
    if (front < last || calm()) {
      motion?.cancel();
      line.current = { first: 0, last: front, began: -Infinity, motion: null };
      onMove(false);
      return;
    }
    const now = performance.now();
    const passedAt = (i) => line.current.began + (i + 1 - line.current.first) * PACE_MS;
    // A line that still moves goes on to the new end. One that waited sets off again from there.
    if (front > last && passedAt(last) <= now) line.current = { first: last + 1, began: now };
    line.current.last = front;

    const stamps = fresh.map((i, nth) => ({ i, delay: Math.max(passedAt(i) - now, nth * NEXT_STAMP_MS) }));
    const waits = new Map([...items.slice(last + 1, front + 1).map((_, i) => [last + 1 + i, passedAt(last + 1 + i) - now]), ...stamps.map(({ i, delay }) => [i, delay + STAMP_MS])]);
    if (!waits.size) return;
    // The browser compares how an item looked and looks when it is asked for its place. From then on the delay is fixed.
    for (const [i, ms] of waits) items[i].style.setProperty('--pass', `${Math.max(0, ms).toFixed()}ms`);
    const passed = items.slice(line.current.first, front + 1);
    const way = wayOver(passed, list.current);
    const rings = stamps.map(({ i }) => ringUnder(signs[i], list.current));
    for (const i of waits.keys()) items[i].style.removeProperty('--pass');
    stamps.forEach(({ i, delay }, nth) => {
      items[i].append(rings[nth]);
      signs[i].animate(STAMP, { delay, duration: STAMP_MS, easing: 'cubic-bezier(.5, 0, .9, .5)', fill: 'backwards' }).onfinish = () => rings[nth].remove();
    });
    if (front > last) {
      line.current.motion = list.current.animate(way, { pseudoElement: '::after', duration: passed.length * PACE_MS, fill: front === items.length - 1 ? 'none' : 'forwards' });
      line.current.motion.currentTime = now - line.current.began;
      line.current.motion.onfinish = () => onMove(false);
      motion?.cancel();
      onMove(true);
    }
  });
}
