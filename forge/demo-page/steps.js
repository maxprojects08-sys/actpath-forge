import { useLayoutEffect, useRef } from 'react';

/** Each `step` of the X-ray and of the quiz is a screen of its own, so it begins at its top. `here`: the visitor sees it. */
export function useFromTop(step, here = true) {
  const last = useRef(step);
  useLayoutEffect(() => {
    if (last.current === step) return undefined;
    last.current = step;
    if (!here) return undefined;
    window.scrollTo(0, 0);
    // A smooth scroll that was still on its way can move the page once more.
    const frame = requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => cancelAnimationFrame(frame);
  }, [step, here]);
}
