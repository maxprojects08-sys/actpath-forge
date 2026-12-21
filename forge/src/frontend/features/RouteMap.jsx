// "Route through the AI Act": the way from the words of the work item or page to the article and the verdict, drawn as
// a line map. The stations are the questions of the Act; the line changes colour where the law catches the text.
import React, { useEffect, useState } from 'react';
import { Box, Button, Heading, Inline, Pressable, Stack, Text, xcss } from '@forge/react';
import { routeOf } from './route.js';
import { RouteCard } from './RouteCard.jsx';
import { END_WIDTH, EndStop, RouteLine, StopRow } from './RouteLine.jsx';

const DRAW_MS = 1500;
// Results whose line has been drawn once. Weak, so a closed panel leaves nothing behind.
const drawn = new WeakSet();

/** Movement only where the browser says it is welcome; where we cannot ask, the map is simply there. */
function mayMove() {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  return Boolean(reduce) && !reduce.matches;
}

/** How many stops are lit: the line draws itself once per result, and is complete from the start everywhere else. */
function useDrawing(result, stops, animate) {
  const begin = () => ({ result, lit: animate && mayMove() && !drawn.has(result) ? 0 : stops });
  const [state, setState] = useState(begin);
  const current = state.result === result ? state : begin();
  const done = current.lit >= stops;
  useEffect(() => {
    drawn.add(result);
    if (done) return undefined;
    const timer = setTimeout(() => setState({ result, lit: current.lit + 1 }), DRAW_MS / stops);
    return () => clearTimeout(timer);
  }, [result, current.lit, done, stops]);
  return done ? Infinity : current.lit;
}

const stationColumn = xcss({
  flexGrow: 1, width: '0px', minWidth: '0px', padding: 'space.0', borderRadius: 'radius.medium', backgroundColor: 'color.background.neutral.subtle',
  ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' },
});
const endColumn = xcss({
  width: END_WIDTH, minWidth: END_WIDTH, padding: 'space.0', borderRadius: 'radius.medium', backgroundColor: 'color.background.neutral.subtle',
  ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' },
});
const name = xcss({ paddingInline: 'space.025', paddingTop: 'space.050' });
const under = xcss({ minHeight: '36px', paddingInline: 'space.025' });
const stemColumn = xcss({ flexGrow: 1, width: '0px', minWidth: '0px' });
const stemEnd = xcss({ width: END_WIDTH, minWidth: END_WIDTH });
const stem = (backgroundColor) => xcss({ width: '2px', height: '12px', backgroundColor });

/** The tag under a stop, in the verdict's colour when it says something about the verdict. */
function tagColor(station, colors) {
  return ['decides', 'also', 'asked'].includes(station.state) ? (colors?.text ?? 'color.text') : 'color.text.subtle';
}

/** The big line: every station can be pressed, and the pressed one is joined to its card. */
function Line({ route, selected, onSelect, lit }) {
  const colors = route.line?.colors;
  return (
    <Stack space="space.0">
      <Inline alignBlock="end" grow="fill">
        {route.stations.map((station, index) => {
          const open = station.id === selected;
          const muted = station.state === 'skipped';
          return (
            <Pressable key={station.id} xcss={stationColumn} onClick={() => onSelect(station.id)}>
              <Box xcss={name}>
                <Text size="small" align="center" weight={open || station.state === 'decides' ? 'bold' : 'medium'} color={muted ? 'color.text.subtlest' : 'color.text'}>{station.name}</Text>
              </Box>
              <StopRow route={route} index={index} lit={lit} />
              <Box xcss={under}>
                <Text size="small" align="center" color="color.text.subtle">{station.ref}</Text>
                {station.tag ? <Text size="small" align="center" weight="medium" color={/** @type {any} */ (tagColor(station, colors))}>{station.tag}</Text> : null}
              </Box>
            </Pressable>
          );
        })}
        <Pressable xcss={endColumn} onClick={() => onSelect('end')}>
          <EndStop route={route} lit={lit} />
          <Box xcss={under}>
            {route.end.duties ? <Text size="small" align="center" color="color.text.subtle">{route.end.duties}</Text> : null}
          </Box>
        </Pressable>
      </Inline>
      <Inline grow="fill">
        {route.stations.map((station) => (
          <Box key={station.id} xcss={stemColumn}>
            {station.id === selected ? <Inline alignInline="center"><Box xcss={stem(colors?.bold ?? 'color.background.accent.gray.subtle')} /></Inline> : null}
          </Box>
        ))}
        <Box xcss={stemEnd}>
          {selected === 'end' ? <Inline alignInline="center"><Box xcss={stem(colors?.bold ?? 'color.background.accent.gray.subtle')} /></Inline> : null}
        </Box>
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
  const shown = version?.result ?? result;
  // A version has its own text, which this panel does not hold: its quotes come from the engine, without a place.
  const route = routeOf(shown, version ? {} : { evidence, answers });
  const [choice, setChoice] = useState(null);
  const lit = useDrawing(shown, (route?.stations.length ?? 0) + 1, animate);
  if (!route) return null;
  const selected = choice?.result === shown ? choice.id : route.start;
  const station = route.stations.find((item) => item.id === selected) ?? route.end;
  const thing = kind === 'page' ? 'page' : 'work item';
  const written = version ? routeOf(result, { evidence, answers }) : null;
  return (
    <Stack space="space.150" testId="actpath-route">
      <Inline spread="space-between" alignBlock="start" space="space.100" shouldWrap>
        <Stack space="space.025">
          <Heading as="h3" size="small">Route through the AI Act</Heading>
          <Text size="small" color="color.text.subtle">
            {version ? 'The same questions, two designs. Compare where each line is stopped.' : `The words of this ${thing}, taken through the Act one question at a time.`}
          </Text>
        </Stack>
        {version ? <Button spacing="compact" onClick={onClearVersion}>Back to the real route</Button> : null}
      </Inline>
      {written ? (
        <Stack space="space.050">
          <Text size="small" weight="medium" color="color.text.subtle">As written</Text>
          <RouteLine result={result} ids={route.stations.map((item) => item.id)} />
          <Text size="small" weight="medium">{`This version: ${version.title}`}</Text>
        </Stack>
      ) : null}
      <Stack space="space.0">
        <Line route={route} selected={station.id} onSelect={(id) => setChoice({ result: shown, id })} lit={lit} />
        <RouteCard station={station} route={route} thing={version ? 'version' : thing} />
      </Stack>
    </Stack>
  );
}
