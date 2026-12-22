// One square per design change that was checked: grey while the law runs, then the colour of its verdict, one after the
// other. The sentence under it says the same in words.
import React, { useEffect, useState } from 'react';
import { Box, Inline } from '@forge/react';

const STEP_MS = 70;
const still = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

/** @param {{ count: number, colors?: string[] }} props */
export function ShipStrip({ count, colors = [] }) {
  const [shown, setShown] = useState(() => (still() ? colors.length : 0));
  const total = colors.length;
  useEffect(() => {
    if (shown >= total) return undefined;
    const timer = setTimeout(() => setShown(shown + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [shown, total]);
  return (
    <Inline space="space.050">
      {Array.from({ length: count }, (_, index) => (
        <Box key={index} xcss={{ flexGrow: 1, height: '10px', borderRadius: 'radius.small', backgroundColor: index < shown ? colors[index] : 'color.background.neutral' }} />
      ))}
    </Inline>
  );
}
