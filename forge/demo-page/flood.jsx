import React, { useLayoutEffect, useRef, useState } from 'react';

/** A click longer ago than this did not cause the new colour: then it spreads from the sign. */
const RECENT_MS = 700;

/**
 * The colour of the verdict behind the ticket. A new one spreads from where the visitor clicked, or from the sign when the
 * answer came by itself. `clicked` holds the last click: { x, y, at } in the window.
 */
export function Flood({ level, clicked }) {
  const box = useRef(null);
  const last = useRef(level);
  const [{ under, wave }, setDrawn] = useState({ under: level, wave: null });
  useLayoutEffect(() => {
    if (level === last.current) return;
    const before = last.current;
    last.current = level;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setDrawn({ under: level, wave: null }); return; }
    const area = box.current.getBoundingClientRect();
    const sign = box.current.parentElement.querySelector('.verdict .sign')?.getBoundingClientRect() ?? area;
    const { x, y, at } = clicked.current ?? { at: -Infinity };
    const from = performance.now() - at < RECENT_MS ? { x, y } : { x: sign.left + sign.width / 2, y: sign.top + sign.height / 2 };
    setDrawn({ under: before, wave: { level, at: `${from.x - area.left}px ${from.y - area.top}px`, key: performance.now() } });
  }, [level, clicked]);
  return (
    <div className="flood" ref={box} data-level={under} aria-hidden="true">
      {wave ? <div key={wave.key} className="wave" data-level={wave.level} style={{ '--from': wave.at }} onAnimationEnd={() => setDrawn({ under: wave.level, wave: null })} /> : null}
    </div>
  );
}
