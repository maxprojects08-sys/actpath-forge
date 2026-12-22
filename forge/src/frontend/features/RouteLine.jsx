// The drawn line of "Route through the AI Act": round stops joined by one continuous bar, ending on the verdict.
// Drawn with Box only, because UI Kit has no SVG: each stop is a column of equal width with half a bar on either side,
// so the columns of two lines above each other always line up.
import React from 'react';
import { Box, Inline, Stack, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { verdictLine } from './lines.js';
import { ORDER, routeOf } from './route.js';

const SURFACE = 'elevation.surface';
// The part of the line that is only passing by: one grey for bars and rings, visible in light and dark.
const CALM = 'color.background.accent.gray.subtle';
const FAINT = 'color.background.accent.gray.subtlest';
const HIGH_RISK = verdictLine({ status: 'classified', verdict: { label: 'HIGH-RISK' } })?.colors;
const GREY = { bold: CALM, soft: FAINT };
// A verdict's colour as a line. The yellow of a warning is too faint for a thin line on white, so its line takes the deepest step
// of the same token, an orange; the verdict at the end keeps the yellow every other screen shows.
const lineColor = (colors) => (colors?.bold === 'color.background.warning.bold' ? 'color.background.warning.bold.pressed' : colors?.bold);
/** The width kept for the verdict at the end of a line, the same for every line. */
export const END_WIDTH = '100px';

const column = xcss({ flexGrow: 1, width: '0px', minWidth: '0px' });
const endColumn = xcss({ width: END_WIDTH, minWidth: END_WIDTH });
// A strut gives every row the height of a verdict on two lines, so stops of every size sit on the same axis as the bar.
const strut = xcss({ width: '0px', height: '40px' });
const thick = (isSmall) => (isSmall ? '4px' : '6px');
const bar = (backgroundColor, isSmall) => xcss({ flexGrow: 1, height: thick(isSmall), ...(backgroundColor ? { backgroundColor } : {}) });

// A disc has a size of its own; a ring only adds padding around it, so both measure the same whatever the box model. The
// padding is always a space token: UI Kit takes a length of our own there only behind a switch of Atlassian's, and would
// drop the ring without it.
const disc = (px, backgroundColor) => xcss({ width: `${px}px`, minWidth: `${px}px`, height: `${px}px`, borderRadius: 'radius.full', backgroundColor });
const ring = (padding, backgroundColor) => xcss({ padding, borderRadius: 'radius.full', backgroundColor });

/** A disc inside one or more rings, from the inside out: [[12, white], ['space.100', red], ['space.050', pink]]. */
function Rings({ discs }) {
  const [[size, color], ...rings] = discs;
  return rings.reduce((inner, [padding, ringColor]) => <Box xcss={ring(padding, ringColor)}>{inner}</Box>, <Box xcss={disc(size, color)} />);
}

/** A stop. Shape tells the state as well as colour: hollow = passed, solid = matched, large ring = decides, dot = never reached. */
function Stop({ state, colors, track, lit, isSmall }) {
  if (!lit) return <Box xcss={disc(isSmall ? 8 : 12, FAINT)} />;
  const own = lineColor(colors);
  if (state === 'decides' || state === 'asked') return <Rings discs={isSmall ? [[8, SURFACE], ['space.075', own]] : [[14, SURFACE], ['space.100', own], ['space.050', colors.soft]]} />;
  if (state === 'also') return <Box xcss={disc(isSmall ? 12 : 20, own)} />;
  if (state === 'noted') return <Rings discs={[[isSmall ? 4 : 12, colors.soft], ['space.050', own]]} />;
  if (state === 'skipped') return <Rings discs={[[isSmall ? 2 : 6, SURFACE], ['space.025', track]]} />;
  return <Rings discs={[[isSmall ? 4 : 10, SURFACE], ['space.050', track]]} />;
}

/** The colours of a station: a stop takes the colour it gives to the rest of the route, also where the exception then lifts it. */
export const stationColors = (route, index) => (route.track[index] === 'high-risk' ? HIGH_RISK : route.line?.colors);

const trackColor = (route, index) => ({ calm: CALM, open: FAINT, 'high-risk': lineColor(HIGH_RISK), verdict: lineColor(route.line?.colors) })[route.track[index]] ?? CALM;

/**
 * One station's piece of a line: half a bar, the stop, half a bar. A station this route does not have (another line above
 * or below it does) is only passed: the bar runs through.
 */
export function StopRow({ route, id, lit = Infinity, isSmall = false }) {
  const index = route.stations.findIndex((station) => station.id === id);
  const passedBefore = route.stations.filter((station) => ORDER.indexOf(station.id) < ORDER.indexOf(id)).length;
  const before = passedBefore ? trackColor(route, passedBefore - 1) : null;
  const height = <Box xcss={strut} />;
  if (index < 0) return <Inline alignBlock="center" grow="fill">{height}<Box xcss={bar(lit > passedBefore ? before : FAINT, isSmall)} /></Inline>;
  const colors = stationColors(route, index) ?? GREY;
  const after = trackColor(route, index);
  return (
    <Inline alignBlock="center" grow="fill">
      {height}
      <Box xcss={bar(before && (lit > index ? before : FAINT), isSmall)} />
      <Stop state={route.stations[index].state} colors={colors} track={before ?? after} lit={lit > index} isSmall={isSmall} />
      <Box xcss={bar(lit > index + 1 ? after : FAINT, isSmall)} />
    </Inline>
  );
}

/** The end of the line: the verdict on its own colour, or a softer plate on the small line. Until the line is there, a grey "Verdict". */
export function EndStop({ route, lit = Infinity, isSmall = false }) {
  const reached = lit > route.stations.length;
  const colors = reached ? route.line?.colors : null;
  const plate = xcss({
    flexGrow: 1, paddingInline: 'space.050', paddingBlock: 'space.025', borderRadius: 'radius.medium',
    backgroundColor: (isSmall ? colors?.soft : colors?.bold) ?? FAINT,
    borderStyle: 'solid', borderWidth: 'border.width', borderColor: colors?.border ?? 'color.border',
  });
  return (
    <Inline alignBlock="center" grow="fill">
      <Box xcss={strut} />
      <Box xcss={xcss({ width: '8px', minWidth: '8px', height: thick(isSmall), backgroundColor: reached ? trackColor(route, route.stations.length - 1) : FAINT })} />
      <Box xcss={plate}>
        <Stack alignInline="center">
          <BoxedText size="small" weight="bold" align="center" color={/** @type {any} */ ((isSmall ? colors?.text : colors?.onBold) ?? 'color.text')}>{`${reached ? route.end.name : 'Verdict'} `}</BoxedText>
        </Stack>
      </Box>
    </Inline>
  );
}

/**
 * The line on its own, for a row in a list: stops and verdict, no labels and no card. Every line has a column for every
 * station, also for one it does not have, so the lines of a list can be compared stop by stop.
 * @param {{ result: any }} props
 */
export function RouteLine({ result }) {
  const route = routeOf(result);
  if (!route) return null;
  return (
    <Inline alignBlock="center" grow="fill" testId="actpath-route-line">
      {ORDER.map((id) => <Box key={id} xcss={column}><StopRow route={route} id={id} isSmall /></Box>)}
      <Box xcss={endColumn}><EndStop route={route} isSmall /></Box>
    </Inline>
  );
}
