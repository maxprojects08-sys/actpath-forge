// Preview screens of "Route through the AI Act", by the names in route.states.js. Every result is a saved answer of the
// real engine (test/fixtures/route-*.json); nothing here is invented.
import React from 'react';
import { Box, Heading, Stack, Text, xcss } from '@forge/react';
import { RouteLine } from '../../src/frontend/features/RouteLine.jsx';
import { RouteMap } from '../../src/frontend/features/RouteMap.jsx';
import cases from '../../test/fixtures/route-cases.json';
import cv from '../../test/fixtures/route-cv.json';
import cvProvider from '../../test/fixtures/route-cv-provider.json';
import exception from '../../test/fixtures/route-exception.json';
import gpai from '../../test/fixtures/route-gpai.json';
import linkedWork from '../../test/fixtures/route-linked-work.json';
import minimal from '../../test/fixtures/route-minimal.json';
import outside from '../../test/fixtures/route-out-of-scope.json';
import product from '../../test/fixtures/route-product.json';
import transparency from '../../test/fixtures/route-transparency.json';
import webcam from '../../test/fixtures/route-webcam.json';
import webcamVersion from '../../test/fixtures/route-webcam-version.json';

const noop = () => {};
// The panel checks title and description as one text, so the evidence is both.
const evidenceOf = (item) => ({ text: `${item.title}\n\n${item.description}`, hasLinkedWork: false });
const map = (item, props) => (
  <RouteMap kind="issue" result={item.result} evidence={evidenceOf(item)} answers={item.answers ?? {}} version={null} onClearVersion={noop} animate={false} {...props} />
);

const version = (written, id, title, item) => map(written, { version: { id, title, result: item.result } });
const row = xcss({ paddingBlock: 'space.100' });

export const screens = {
  'route-prohibited': map(webcam),
  'route-high-risk': map(cv),
  'route-passed-station': map(cv),
  'route-duties': map(cv),
  'route-minimal': map(minimal),
  'route-transparency': map(transparency),
  'route-product': map(product),
  'route-exception': map(exception),
  'route-model': map(gpai),
  'route-out-of-scope': map(outside),
  'route-linked-work': map(linkedWork, { evidence: { text: linkedWork.text, linkedText: linkedWork.linkedText, hasLinkedWork: true } }),
  // Matched by meaning: the engine has no phrase to quote, only its closest example.
  'route-closest-example': map(cases['closest-example']),
  'route-version': version(webcam, 'speaking-time', 'Show speaking time per team', webcamVersion),
  'route-version-question': version(cvProvider, 'one-format', 'Convert CVs into one common format', cases['exception-question']),
  'route-drawing': map(cv, { animate: true }),
  // The small line another feature can place in a row.
  'route-lines': (
    <Stack>
      <Heading as="h3" size="small">One line per work item</Heading>
      {[webcam, cv, exception, transparency, gpai, outside, minimal].map((item) => (
        <Box key={item.title} xcss={row}><Text>{item.title}</Text><RouteLine result={item.result} /></Box>
      ))}
    </Stack>
  ),
};
