// Preview screens of "Route through the AI Act", by the names in route.states.js. Every result is a saved answer of the
// real engine (test/fixtures/route-*.json); nothing here is invented.
import React from 'react';
import { RouteMap } from '../../src/frontend/features/RouteMap.jsx';
import cv from '../../test/fixtures/route-cv.json';
import exception from '../../test/fixtures/route-exception.json';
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

export const screens = {
  'route-prohibited': map(webcam),
  'route-high-risk': map(cv),
  'route-passed-station': map(cv),
  'route-minimal': map(minimal),
  'route-transparency': map(transparency),
  'route-product': map(product),
  'route-exception': map(exception),
  'route-out-of-scope': map(outside),
  'route-version': map(webcam, { version: { id: 'speaking-time', title: 'Show speaking time per team', result: webcamVersion.result } }),
  'route-linked-work': map(linkedWork, { evidence: { text: linkedWork.text, linkedText: linkedWork.linkedText, hasLinkedWork: true } }),
  'route-drawing': map(cv, { animate: true }),
};
