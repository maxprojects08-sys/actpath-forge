// "Route through the AI Act": the way from the words of the work item or page to the article and the verdict, drawn as
// a line map. The stations are the questions of the Act; the line changes colour where the law catches the text.
import React, { useEffect, useState } from 'react';
import { Box, Button, Heading, Inline, Pressable, Stack, Text, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { columnsOf, compareRoutes, routeOf, STATIONS } from './route.js';
import { RouteCard } from './RouteCard.jsx';
import { END_WIDTH, EndStop, stationColors, StopRow } from './RouteLine.jsx';

const DRAW_MS = 1500;
// Results whose line has been drawn once. Weak, so a closed panel leaves nothing behind.
const drawn = new WeakSet();

/** Movement only where the browser says it is welcome; where we cannot ask, the map is simply there. */
function mayMove() {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  return Boolean(reduce) && !reduce.matches;
}

/**
 * How many stops are lit, and a way to finish at once. The line draws itself once per result, and is complete from the
 * start everywhere else.
 * @returns {[number, () => void]}
 */
function useDrawing(result, stops, animate) {
  const begin = () => ({ result, since: Date.now(), lit: result && animate && mayMove() && !drawn.has(result) ? 0 : stops });
  const [state, setState] = useState(begin);
  // A new result starts its own line. Kept in the state at once, so a re-render on the way does not cut it short.
  if (state.result !== result) setState(begin());
  const current = state.result === result ? state : begin();
  const done = current.lit >= stops;
  useEffect(() => {
    if (result) drawn.add(result);
    if (done) return undefined;
    const step = DRAW_MS / stops;
    // Counted by the clock, so a slow timer (a tab in the background) skips stops instead of taking longer.
    const next = () => Math.max(current.lit + 1, Math.floor((Date.now() - current.since) / step));
    const timer = setTimeout(() => setState({ ...current, lit: next() }), step);
    return () => clearTimeout(timer);
  }, [result, current.lit, done, stops]);
  return [done ? Infinity : current.lit, () => setState({ ...current, lit: stops })];
}

/** Has the line got as far as this station, or as the verdict at its end? */
const isReached = (route, station, lit) => lit > (station.id === 'end' ? route.stations.length : route.stations.indexOf(station));

// UI Kit's Text is an inline span, so the centring comes from the column.
const base = /** @type {const} */ ({ padding: 'space.0', borderRadius: 'radius.medium', textAlign: 'center', backgroundColor: 'color.background.neutral.subtle' });
const hover = /** @type {const} */ ({ ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' } });
// Equal columns, never narrower than the longest word in them. In a panel narrower than about 400 px (six stations) or
// 445 px (seven) the row breaks, and the verdict goes to a line of its own.
const column = (count) => /** @type {const} */ ({ flexGrow: 1, width: '0px', minWidth: count > 6 ? '49px' : '50px' });
const endColumn = xcss({ ...base, ...hover, width: END_WIDTH, minWidth: END_WIDTH });
const name = xcss({ paddingTop: 'space.050', textAlign: 'center' });
// Room for the article and a tag of two lines, the same under every stop, so all stops stay on one axis.
const underHeight = xcss({ width: '0px', height: '60px' });
const stem = (color) => xcss({ flexGrow: 1, width: '0px', marginTop: 'space.050', borderLeftStyle: 'solid', borderLeftWidth: 'border.width.selected', borderLeftColor: color });

// A long title takes a second row of its own instead of pushing the button down.
const versionTitle = xcss({ flexGrow: 1, width: '0px', minWidth: '200px' });

// A token again, for the same reason as the rings of a stop: a number of our own is behind a switch.
const comingCard = xcss({ opacity: 'opacity.loading' });

/** The tag under a stop, in the verdict's colour when it says something about the verdict. */
function tagColor(station, colors) {
  return ['decides', 'also', 'asked'].includes(station.state) ? (colors?.text ?? 'color.text') : 'color.text.subtle';
}

/** The colour of a station's stem and card: the verdict's where words matched, grey where the route only passed by. */
function cardColor(route, station) {
  const own = ['decides', 'also', 'noted'].includes(station.state) ? stationColors(route, route.stations.indexOf(station))?.border : null;
  // The plain border of a verdict without a colour of its own is too faint for a stem.
  return own && own !== 'color.border' ? own : 'color.border.bold';
}

/** What stands under a stop. For the open station a stem fills the rest of the height, down to its card. */
function Under({ children, stemColor }) {
  return (
    <Inline alignBlock="stretch" grow="fill">
      <Box xcss={underHeight} />
      <Stack grow="fill" alignInline="center">
        {children}
        {stemColor ? <Box xcss={stem(stemColor)} /> : null}
      </Stack>
    </Inline>
  );
}

/** Words on two rows, so neighbours never run into one sentence: "AI / system?", "Banned / practice?", "Ruled / out". */
function TwoRows({ children, ...text }) {
  const words = children.split(' ');
  const half = Math.ceil(words.length / 2);
  const rows = [words.slice(0, half), words.slice(half)].filter((row) => row.length);
  // The space at the end of every row keeps the words apart in the accessible name of the button.
  return <Stack alignInline="center">{rows.map((row, index) => <BoxedText key={index} size="small" align="center" {...text}>{`${row.join(' ')} `}</BoxedText>)}</Stack>;
}

const endSlot = xcss({ width: END_WIDTH, minWidth: END_WIDTH });
// The narrowest panel we design for, 520 px, leaves this much room for the map.
const ROOM = 480;
// As wide as its words, also in a narrow column: the columns beside it are empty.
const ticket = (colors) => xcss({
  minWidth: 'max-content', paddingInline: 'space.075', paddingBlock: 'space.025', borderRadius: 'radius.medium',
  borderStyle: 'solid', borderWidth: 'border.width', borderColor: colors?.border ?? 'color.border', backgroundColor: colors?.soft ?? 'color.background.neutral',
});

/**
 * The words on their way: above the stop the line has reached, and in the verdict's colour where the law catches them.
 * Where no phrase can be quoted, the work item or the page itself is on its way.
 */
function TravellingWords({ route, ids, lit, thing }) {
  const words = route.words ?? `This ${thing}`;
  const goal = route.decidedAt >= 0 ? route.decidedAt : route.stations.length;
  const here = route.stations[Math.min(goal, Math.max(0, lit - 1))]?.id ?? 'end';
  const colors = lit > goal ? route.line?.colors : null;
  // Centred over its stop, unless a long phrase would then leave the panel on either side.
  const end = parseInt(END_WIDTH, 10);
  const align = (id, index) => {
    const center = id === 'end' ? ROOM - end / 2 : ((ROOM - end) / ids.length) * (index + 0.5);
    const half = words.length * 3.5 + 8;
    return half > center ? 'start' : half > ROOM - center ? 'end' : 'center';
  };
  return (
    <Inline grow="fill" shouldWrap>
      {[...ids, 'end'].map((id, index) => (
        <Box key={id} xcss={id === 'end' ? endSlot : xcss(column(ids.length))}>
          {id === here ? (
            <Stack alignInline={align(id, index)}>
              <Box xcss={ticket(colors)}><Text size="small" weight="bold" color={/** @type {any} */ (colors?.text ?? 'color.text')}>{words}</Text></Box>
            </Stack>
          ) : null}
        </Box>
      ))}
    </Inline>
  );
}

/**
 * The big line: every station can be pressed, and the pressed one is joined to its card. With `other` (the route of the
 * text as written) a second, smaller line runs above it through the same stations.
 */
function Line({ route, other, selected, onSelect, lit, thing }) {
  const colors = route.line?.colors;
  const { ids, label } = columnsOf([route, other]);
  // While the line draws itself all stops look alike: a stop shows what happened there when the line reaches it.
  const stemColor = (item) => (item.id === selected && isReached(route, item, lit) ? cardColor(route, item) : null);
  return (
    <Stack space="space.025">
      {other ? null : <TravellingWords route={route} ids={ids} lit={lit} thing={thing} />}
      <Inline alignBlock="end" grow="fill" shouldWrap>
        {ids.map((id) => {
          const station = route.stations.find((item) => item.id === id);
          const reached = Boolean(station) && isReached(route, station, lit);
          const inside = (
            <>
              <Box xcss={name}>
                <TwoRows weight={reached && (id === selected || station.state === 'decides') ? 'bold' : 'medium'}
                  color={!station || (reached && station.state === 'skipped') ? 'color.text.subtlest' : 'color.text'}>{label(id)}</TwoRows>
              </Box>
              {other ? <StopRow route={other} id={id} isSmall /> : null}
              <StopRow route={route} id={id} lit={lit} />
              <Under stemColor={station ? stemColor(station) : null}>
                <BoxedText size="small" align="center" color="color.text.subtle">{`${STATIONS[id].ref} `}</BoxedText>
                {reached && station.tag ? <TwoRows weight="medium" color={tagColor(station, colors)}>{station.tag}</TwoRows> : null}
              </Under>
            </>
          );
          return station
            ? <Pressable key={id} xcss={xcss({ ...base, ...hover, ...column(ids.length) })} onClick={() => onSelect(id)}>{inside}</Pressable>
            : <Box key={id} xcss={xcss({ ...base, ...column(ids.length) })}>{inside}</Box>;
        })}
        <Pressable xcss={endColumn} onClick={() => onSelect('end')}>
          {other ? <BoxedText size="small" align="center" color="color.text.subtle">{'As written '}</BoxedText> : null}
          {other ? <EndStop route={other} isSmall /> : null}
          <EndStop route={route} lit={lit} />
          <Under stemColor={stemColor(route.end)}>
            {other ? <BoxedText size="small" align="center" weight="medium" color="color.text">{'This version '}</BoxedText> : null}
            {(isReached(route, route.end, lit) ? route.end.duties : []).slice(0, other ? 1 : 2).map((row) => <BoxedText key={row} size="small" align="center" color="color.text.subtle">{`${row} `}</BoxedText>)}
          </Under>
        </Pressable>
      </Inline>
    </Stack>
  );
}

/**
 * `version` is a design chosen in "Find a version you can ship" ({ id, title, result }); the map then draws its route
 * under the route of the text as written.
 * @param {{ kind: 'issue' | 'page', result: any, evidence?: any, answers?: any, version?: any, onClearVersion?: () => void, animate?: boolean }} props
 */
export function RouteMap({ kind, result, evidence, answers, version, onClearVersion, animate = true }) {
  // A version has its own text, which this panel does not hold: its quotes come from the engine, without a place.
  const other = version ? routeOf(version.result) : null;
  const written = routeOf(result, { evidence, answers });
  const route = other ?? written;
  const shown = other ? version.result : result;
  const [choice, setChoice] = useState(null);
  const [lit, finishDrawing] = useDrawing(shown, (route?.stations.length ?? 0) + 1, animate);
  if (!route) return null;
  const selected = choice?.result === shown ? choice.id : route.start;
  const station = route.stations.find((item) => item.id === selected) ?? route.end;
  const thing = kind === 'page' ? 'page' : 'work item';
  const select = (id) => {
    finishDrawing();
    setChoice({ result: shown, id });
  };
  return (
    <Stack space="space.150" testId="actpath-route">
      <Stack space="space.025">
        <Heading as="h3" size="small">Route through the AI Act</Heading>
        <BoxedText size="small" color="color.text.subtle">
          {other && written ? compareRoutes(written, other) : `${evidence?.hasLinkedWork ? `This ${thing} and its linked work` : `The words of this ${thing}`}, taken through the AI Act one question at a time.`}
        </BoxedText>
      </Stack>
      {other ? (
        <Inline alignBlock="center" space="space.200" rowSpace="space.050" shouldWrap>
          <Box xcss={versionTitle}><Text weight="bold">{`This version: ${version.title}`}</Text></Box>
          <Button spacing="compact" onClick={onClearVersion}>Back to the real route</Button>
        </Inline>
      ) : null}
      <Stack space="space.0">
        <Line route={route} other={other ? written : null} selected={station.id} onSelect={select} lit={lit} thing={thing} />
        {/* The card keeps its room while the line is on its way, so nothing below it jumps. */}
        <Box xcss={isReached(route, station, lit) ? undefined : comingCard}>
          <RouteCard station={station} color={cardColor(route, station)} thing={other ? 'version' : thing} />
        </Box>
      </Stack>
    </Stack>
  );
}
