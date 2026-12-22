import { flushSync } from 'react-dom';
import { calm } from './moving.js';

/** What is waiting for the browser to have its picture of the last screen, which takes one frame. Null when nothing is. */
let waiting = null;

/**
 * Changes the screen with `update`, and with a view transition where the browser has them (steps.css says what moves).
 * `way` is where the visitor goes: "on", "back", or to the "side", to another part of the menu. `after` runs on the new
 * screen before it is drawn. Nothing waits for the movement: the new screen is there, and can be pressed, from its start.
 */
export function move(way, update, after) {
  const root = document.documentElement;
  root.dataset.way = way;
  if (waiting) { waiting.push({ update, after }); return; }
  const smooth = Boolean(document.startViewTransition) && !calm() && !document.hidden;
  root.toggleAttribute('data-moves', smooth);
  if (!smooth) {
    if (!after) { update(); return; }
    flushSync(update);
    after();
    return;
  }
  waiting = [{ update, after }];
  const { ready, finished } = document.startViewTransition(() => {
    const all = waiting;
    waiting = null;
    flushSync(() => all.forEach((one) => one.update()));
    all.forEach((one) => one.after?.());
  });
  // The next change ends this one early, which is no error.
  for (const promise of [ready, finished]) promise.catch(() => {});
}
/** Runs `update` now, or together with a change of screen that is about to happen, so that they are drawn as one. */
export function inOrder(update) {
  if (waiting) waiting.push({ update }); else update();
}
