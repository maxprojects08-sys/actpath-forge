import { flushSync } from 'react-dom';
import { calm } from './moving.js';

/** Where the words of a ticket are: in the box, in its card, or in the row of the X-ray that was opened. */
const CARDS = '.home .box, main > .wide > .ticket, .xray:not([hidden]) [data-opened]';
/** What is waiting for the browser to have its picture of the last screen, which takes one frame. Null when nothing is. */
let waiting = null;
/** The change that is on its way. */
let moving = null;

/**
 * Changes the screen with `update`, and with a view transition where the browser has them (steps.css says what moves).
 * `way` is where the visitor goes: "on", "back", or to the "side", where the visitor's words do not come along. `after` runs on the new
 * screen before it is drawn. Nothing waits for the movement: the new screen is there, and can be pressed, from its start.
 */
export function move(way, update, after) {
  if (waiting) { waiting.push({ update, after }); return; }
  const { dataset } = document.documentElement;
  if (!document.startViewTransition || document.hidden || calm()) {
    delete dataset.moves;
    dataset.way = way;
    if (!after) { update(); return; }
    flushSync(update);
    after();
    return;
  }
  waiting = [{ update, after }];
  // The visitor's words travel between two screens that both show them.
  const card = way !== 'side' && document.querySelector(CARDS) ? 'card' : '';
  delete dataset.arriving;
  dataset.leaving = card;
  const change = document.startViewTransition(() => {
    const all = waiting;
    waiting = null;
    delete dataset.leaving;
    dataset.arriving = card;
    dataset.moves = card;
    dataset.way = way;
    flushSync(() => all.forEach((one) => one.update()));
    all.forEach((one) => one.after?.());
  });
  moving = change;
  // The next change ends this one early, which is no error. The card keeps its name until then: WebKit leaves it out for a
  // moment when it loses that.
  change.ready.catch(() => {});
  change.finished.catch(() => {}).then(() => { if (moving === change) moving = null; });
}
/** Runs `update` now, or together with a change of screen that is about to happen, so that they are drawn as one. */
export function inOrder(update) {
  if (waiting) waiting.push({ update }); else update();
}
/** The card that travels is a picture until it has arrived, and a click on it reaches what is behind. So it is passed on. */
export function passClicksOn() {
  const PRESSED = 'a, button, textarea, summary';
  const click = ({ target, clientX, clientY, isTrusted }) => {
    if (!moving || !isTrusted || target.closest(PRESSED)) return;
    moving.skipTransition();
    requestAnimationFrame(() => {
      const meant = document.elementFromPoint(clientX, clientY)?.closest(PRESSED);
      if (meant?.matches('textarea')) meant.focus(); else meant?.click();
    });
  };
  window.addEventListener('click', click);
  return () => window.removeEventListener('click', click);
}
