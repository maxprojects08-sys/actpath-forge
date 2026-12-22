import { useLayoutEffect, useRef } from 'react';

/** Each `step` of the X-ray and of the quiz is a screen of its own, so it begins at its top. `here`: the visitor sees it. */
export function useFromTop(step, here = true) {
  const last = useRef(step);
  useLayoutEffect(() => {
    if (last.current === step) return;
    last.current = step;
    if (here) window.scrollTo(0, 0);
  }, [step, here]);
}
