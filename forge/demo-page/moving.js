/** Whether the visitor asked for no movement. */
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const running = new Set();
/** Follows a movement to its end, and then tidies up with `after`. */
export function run(animation, after) {
  const end = () => { if (running.delete(end)) { animation.cancel(); after(); } };
  running.add(end);
  animation.onfinish = end;
}
/** Begins with the next picture on screen, unless everything has ended by then. */
export function soon(begin) {
  const frame = requestAnimationFrame(() => { running.delete(end); begin(); });
  const end = () => { running.delete(end); cancelAnimationFrame(frame); };
  running.add(end);
}
/** Ends everything that still moves. The page itself is already in its new state. */
export const endAll = () => { for (const end of running) end(); };
