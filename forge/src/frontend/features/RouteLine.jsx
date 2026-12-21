// The drawn line of "Route through the AI Act": round stops joined by one continuous bar, ending on the verdict.
// Drawn with Box only, because UI Kit has no SVG: each stop is a column of equal width with half a bar on either side,
// so the columns of two lines above each other always line up.
import React from 'react';
import { Box, Inline, Text, xcss } from '@forge/react';
import { routeOf } from './route.js';

const SURFACE = 'elevation.surface';
// The part of the line that is only passing by: one grey for bars and rings, visible in light and dark.
const CALM = 'color.background.accent.gray.subtle';
const FAINT = 'color.background.accent.gray.subtlest';
/** The width kept for the verdict at the end of a line, the same for every line. */
export const END_WIDTH = '104px';

const column = xcss({ flexGrow: 1, width: '0px', minWidth: '0px' });
const endColumn = xcss({ width: END_WIDTH, minWidth: END_WIDTH });
// A strut gives the row its height, so stops of every size sit on the same axis as the bar.
const strut = (height) => xcss({ width: '0px', height });
const bar = (backgroundColor) => xcss({ flexGrow: 1, height: '4px', ...(backgroundColor ? { backgroundColor } : {}) });

const disc = (px, backgroundColor, inner = 0) => xcss({
  width: `${px}px`, minWidth: `${px}px`, height: `${px}px`, borderRadius: 'radius.full', backgroundColor,
  ...(inner ? { padding: `${(px - inner) / 2}px` } : {}),
});

/** A stop. Shape tells the state as well as colour: hollow = passed, solid = matched, large ring = decides, dot = never reached. */
function Stop({ state, colors, lit, isSmall }) {
  if (!lit) return <Box xcss={disc(isSmall ? 8 : 12, FAINT)} />;
  if (state === 'decides' || state === 'asked') {
    const [halo, body, eye] = isSmall ? [20, 20, 8] : [36, 28, 12];
    const core = <Box xcss={disc(body, colors.bold, eye)}><Box xcss={disc(eye, SURFACE)} /></Box>;
    return halo === body ? core : <Box xcss={disc(halo, colors.soft, body)}>{core}</Box>;
  }
  if (state === 'also' || state === 'noted') {
    return <Box xcss={disc(isSmall ? 12 : 18, colors.bold, state === 'noted' ? (isSmall ? 6 : 10) : 0)}>{state === 'noted' ? <Box xcss={disc(isSmall ? 6 : 10, colors.soft)} /> : null}</Box>;
  }
  if (state === 'skipped') return <Box xcss={disc(isSmall ? 6 : 8, colors.track, isSmall ? 2 : 4)}><Box xcss={disc(isSmall ? 2 : 4, SURFACE)} /></Box>;
  const [ring, hole] = isSmall ? [12, 6] : [16, 8];
  return <Box xcss={disc(ring, colors.track, hole)}><Box xcss={disc(hole, SURFACE)} /></Box>;
}

/**
 * The colours of the line before and after stop `index`: grey while it is only passing by, the verdict's colour from the
 * station that decides it. A route that nothing stops takes the verdict's colour on its last stretch.
 */
export function trackColors(route, index) {
  const from = route.decidedAt >= 0 ? route.decidedAt : route.stations.length - 1;
  const color = route.line?.colors.bold ?? CALM;
  return { before: index > from ? color : CALM, after: index >= from ? color : CALM };
}

/** One stop with its half bars: the shared piece of the big map and the small line. */
export function StopRow({ route, index, lit = Infinity, isSmall = false }) {
  const { state } = route.stations[index];
  const { before, after } = trackColors(route, index);
  const colors = { ...(route.line?.colors ?? { bold: CALM, soft: FAINT }), track: before };
  return (
    <Inline alignBlock="center" grow="fill">
      <Box xcss={strut(isSmall ? '24px' : '40px')} />
      <Box xcss={bar(index === 0 ? null : lit > index ? before : FAINT)} />
      <Stop state={state} colors={colors} lit={lit > index} isSmall={isSmall} />
      <Box xcss={bar(lit > index + 1 ? after : FAINT)} />
    </Inline>
  );
}

/** The end of the line: the verdict on its own colour. Grey until the line has reached it. */
export function EndStop({ route, lit = Infinity, isSmall = false }) {
  const reached = lit > route.stations.length;
  const { after } = trackColors(route, route.stations.length - 1);
  const colors = route.line?.colors;
  const plate = xcss({
    flexGrow: 1, paddingInline: 'space.075', paddingBlock: isSmall ? 'space.025' : 'space.075',
    borderRadius: 'radius.medium', backgroundColor: reached && colors ? colors.bold : FAINT,
  });
  return (
    <Inline alignBlock="center" grow="fill">
      <Box xcss={strut(isSmall ? '24px' : '40px')} />
      <Box xcss={xcss({ width: '10px', minWidth: '10px', height: '4px', backgroundColor: reached ? after : FAINT })} />
      <Box xcss={plate}>
        <Text size="small" weight="bold" align="center" color={/** @type {any} */ (reached && colors ? colors.onBold : 'color.text')}>{route.end.name}</Text>
      </Box>
    </Inline>
  );
}

/**
 * The line on its own, for a row or a comparison: stops and verdict, no labels and no card.
 * `ids` keeps the columns of another line, so two routes can be read one above the other.
 * @param {{ result: any, ids?: string[] }} props
 */
export function RouteLine({ result, ids }) {
  const route = routeOf(result);
  if (!route) return null;
  const columns = ids ?? route.stations.map((station) => station.id);
  return (
    <Inline alignBlock="center" grow="fill" testId="actpath-route-line">
      {columns.map((id) => {
        const index = route.stations.findIndex((station) => station.id === id);
        return <Box key={id} xcss={column}>{index >= 0 ? <StopRow route={route} index={index} isSmall /> : null}</Box>;
      })}
      <Box xcss={endColumn}><EndStop route={route} isSmall /></Box>
    </Inline>
  );
}
