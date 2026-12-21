// The drawn line of "Route through the AI Act": round stops joined by one continuous bar, ending on the verdict.
// Drawn with Box only, because UI Kit has no SVG: each stop is a column of equal width with half a bar on either side,
// so the columns of two lines above each other always line up.
import React from 'react';
import { Box, Inline, Text, xcss } from '@forge/react';
import { verdictLine } from './lines.js';
import { routeOf } from './route.js';

const SURFACE = 'elevation.surface';
// The part of the line that is only passing by: one grey for bars and rings, visible in light and dark.
export const CALM = 'color.background.accent.gray.subtle';
const FAINT = 'color.background.accent.gray.subtlest';
const HIGH_RISK = verdictLine({ status: 'classified', verdict: { label: 'HIGH-RISK' } })?.colors;
const GREY = { bold: CALM, soft: FAINT };
/** The width kept for the verdict at the end of a line, the same for every line. */
export const END_WIDTH = '104px';

const column = xcss({ flexGrow: 1, width: '0px', minWidth: '0px' });
const endColumn = xcss({ width: END_WIDTH, minWidth: END_WIDTH });
// A strut gives the row its height, so stops of every size sit on the same axis as the bar.
const strut = (height) => xcss({ width: '0px', height });
const bar = (backgroundColor) => xcss({ flexGrow: 1, height: '4px', ...(backgroundColor ? { backgroundColor } : {}) });

// A disc has a size of its own; a ring only adds padding around it, so both measure the same whatever the box model.
const disc = (px, backgroundColor) => xcss({ width: `${px}px`, minWidth: `${px}px`, height: `${px}px`, borderRadius: 'radius.full', backgroundColor });
const ring = (px, backgroundColor) => xcss({ padding: `${px}px`, borderRadius: 'radius.full', backgroundColor });

/** A disc inside one or more rings, from the inside out: [[12, white], [8, red], [4, pink]]. */
function Rings({ discs }) {
  const [[size, color], ...rings] = discs;
  return rings.reduce((inner, [width, ringColor]) => <Box xcss={ring(width, ringColor)}>{inner}</Box>, <Box xcss={disc(size, color)} />);
}

/** A stop. Shape tells the state as well as colour: hollow = passed, solid = matched, large ring = decides, dot = never reached. */
function Stop({ state, colors, track, lit, isSmall }) {
  if (!lit) return <Box xcss={disc(isSmall ? 8 : 12, FAINT)} />;
  if (state === 'decides' || state === 'asked') return <Rings discs={isSmall ? [[8, SURFACE], [6, colors.bold]] : [[12, SURFACE], [8, colors.bold], [4, colors.soft]]} />;
  if (state === 'also') return <Box xcss={disc(isSmall ? 12 : 18, colors.bold)} />;
  if (state === 'noted') return <Rings discs={isSmall ? [[6, colors.soft], [3, colors.bold]] : [[10, colors.soft], [4, colors.bold]]} />;
  if (state === 'skipped') return <Rings discs={[[isSmall ? 2 : 4, SURFACE], [2, track]]} />;
  return <Rings discs={isSmall ? [[6, SURFACE], [3, track]] : [[10, SURFACE], [3, track]]} />;
}

const trackColor = (route, index) => ({ calm: CALM, open: FAINT, 'high-risk': HIGH_RISK?.bold, verdict: route.line?.colors.bold })[route.track[index]] ?? CALM;

/** One stop with its half bars: the shared piece of the big map and the small line. */
export function StopRow({ route, index, lit = Infinity, isSmall = false }) {
  const after = trackColor(route, index);
  const before = index ? trackColor(route, index - 1) : after;
  // A stop belongs to the line that leaves it, so a match takes the colour it gives to the rest of the route.
  const colors = route.track[index] === 'high-risk' ? HIGH_RISK : route.line?.colors ?? GREY;
  return (
    <Inline alignBlock="center" grow="fill">
      <Box xcss={strut(isSmall ? '24px' : '40px')} />
      <Box xcss={bar(index === 0 ? null : lit > index ? before : FAINT)} />
      <Stop state={route.stations[index].state} colors={colors} track={before} lit={lit > index} isSmall={isSmall} />
      <Box xcss={bar(lit > index + 1 ? after : FAINT)} />
    </Inline>
  );
}

/** The end of the line: the verdict on its own colour, or a softer plate on the small line. Grey until the line is there. */
export function EndStop({ route, lit = Infinity, isSmall = false }) {
  const reached = lit > route.stations.length;
  const colors = reached ? route.line?.colors : null;
  const plate = xcss({
    flexGrow: 1, paddingInline: 'space.050', paddingBlock: isSmall ? 'space.025' : 'space.050', borderRadius: 'radius.medium',
    backgroundColor: (isSmall ? colors?.soft : colors?.bold) ?? FAINT,
  });
  return (
    <Inline alignBlock="center" grow="fill">
      <Box xcss={strut(isSmall ? '24px' : '40px')} />
      <Box xcss={xcss({ width: '8px', minWidth: '8px', height: '4px', backgroundColor: reached ? trackColor(route, route.stations.length - 1) : FAINT })} />
      <Box xcss={plate}>
        <Text size="small" weight="bold" align="center" color={/** @type {any} */ ((isSmall ? colors?.text : colors?.onBold) ?? 'color.text')}>{route.end.name}</Text>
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
