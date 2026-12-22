import { useEffect } from 'react';

const HEADINGS = 'h1, h2, h3, h4';
const headingsIn = (part) => [...part.querySelectorAll(HEADINGS)].filter((node) => node.getClientRects().length && !node.closest('[inert]'));
const inPage = (node) => node.getBoundingClientRect().top + window.scrollY;

/** Moves the keyboard to a heading, by default the first one of `part`, and the window too when that is out of sight. */
export function focusHeading(part, heading = headingsIn(part)[0]) {
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  const { top, bottom } = heading.getBoundingClientRect();
  // A heading under the bar at the top is out of sight too.
  if (top < (document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0) || bottom > window.innerHeight) heading.scrollIntoView({ block: 'start' });
}

/** Past the links at the top: to the heading of `side`, or while that is closed to the verdict or the first button on the `stand`. */
export function skipTo(side, stand) {
  const goal = headingsIn(side)[0] ?? stand.querySelector('.word') ?? stand.querySelector('.next .button');
  if (goal.tabIndex < 0) goal.tabIndex = -1;
  goal.focus();
}

/**
 * The buttons on the stand are the answers to an open question, or a way to try again. When they have done that, the
 * keyboard goes on to the button that is there now.
 */
export function useNextFocus(box) {
  useEffect(() => {
    let held = null;
    const hold = ({ target }) => { held = target.closest('.verdict .next') ? target : null; };
    const watch = new MutationObserver(() => {
      if (!held || held.isConnected || document.activeElement !== document.body) return;
      held = box.current.querySelector('.verdict .next .button');
      held?.focus({ preventScroll: true });
    });
    document.addEventListener('focusin', hold);
    watch.observe(box.current, { childList: true, subtree: true });
    return () => { watch.disconnect(); document.removeEventListener('focusin', hold); };
  }, [box]);
}

/**
 * Many buttons go away when they are pressed: the answers to a question, "X-ray my backlog", "Next case". A browser then
 * puts the keyboard back to the top of the page, and what comes next can be far above the window. This brings both to it: to
 * the heading that is new around the place of the button, or else to the one that the button was under.
 */
export function useKeptFocus(box) {
  useEffect(() => {
    const node = box.current;
    let [held, around, known, place] = [null, [], new Set(), 0];
    const hold = ({ target }) => {
      [held, around, known, place] = [target, [], new Set(node.querySelectorAll(HEADINGS)), inPage(target)];
      for (let part = target.parentElement; node.contains(part); part = part.parentElement) around.push(part);
    };
    const watch = new MutationObserver(() => {
      if (!held || held.isConnected || document.activeElement !== document.body) return;
      const part = around.find((each) => each.isConnected && headingsIn(each).length);
      const headings = part ? headingsIn(part) : [];
      focusHeading(part, headings.find((heading) => !known.has(heading)) ?? headings.filter((heading) => inPage(heading) <= place).at(-1) ?? headings[0]);
    });
    for (const event of ['focusin', 'click']) node.addEventListener(event, hold, true);
    watch.observe(node, { childList: true, subtree: true });
    return () => { watch.disconnect(); for (const event of ['focusin', 'click']) node.removeEventListener(event, hold, true); };
  }, [box]);
}
