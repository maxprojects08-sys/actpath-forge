import { flushSync } from 'react-dom';
import { calm } from './moving.js';

let runs = 0;
/**
 * Makes a change with the browser's own view transition: a part with the same `view-transition-name` before and after moves
 * from its old place to its new one. `kind` is on <html> as `data-morph` while it runs, so that names and motion belong to
 * this change only. Where a browser has no view transitions, or the visitor wants no movement, the change is there at once.
 * `named` runs right after the change, for names that only the new screen can get.
 */
export function morph(kind, change, named) {
  if (!document.startViewTransition || calm() || document.visibilityState !== 'visible') { change(); return; }
  const root = document.documentElement;
  const run = ++runs;
  root.dataset.morph = kind;
  const { ready, finished } = document.startViewTransition(() => { flushSync(change); named?.(); });
  // A second change ends the first one, and the browser reports that as an error.
  ready.catch(() => {});
  finished.catch(() => {}).then(() => { if (run === runs) delete root.dataset.morph; });
}
