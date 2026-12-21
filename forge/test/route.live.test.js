// The saved answers behind the route map (test/fixtures/route-*.json) against the engine itself: for every text the
// engine must still give an answer that draws the same map. Skipped unless ACTPATH_LIVE_URL is set:
//   uvicorn api.index:app --port 8765 &  ACTPATH_LIVE_URL=http://localhost:8765 node --test test/route.live.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { routeOf } from '../src/frontend/features/route.js';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';

const base = process.env.ACTPATH_LIVE_URL;
const folder = new URL('./fixtures/', import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, folder)));
const saved = Object.entries(Object.fromEntries(readdirSync(folder).filter((file) => /^route-.*\.json$/.test(file)).flatMap((file) => (
  file === 'route-cases.json' ? Object.entries(read(file)) : [[file.slice(6, -5), read(file)]]
))));

test('the engine still draws every saved map', { skip: base ? false : 'ACTPATH_LIVE_URL is not set' }, async () => {
  assert.ok(saved.length >= 30, `${saved.length} saved answers`);
  const check = async ([name, { title, description, text, linkedText, role, answers, result }]) => {
    // Linked work travels under its own heading in the same text, as describeWithContext in src/twg/context.js sends it.
    const body = text ? { description: `${text}\n\n${GRAPH_CONTEXT_HEADING}\n${linkedText}`, role } : { title, description, role, ...(answers ? { answers } : {}) };
    const response = await fetch(`${base}/api/forge/classify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(response.status, 200, name);
    const evidence = text ? { text, linkedText, hasLinkedWork: true } : { text: `${title}\n\n${description}`, hasLinkedWork: false };
    assert.deepEqual(routeOf(await response.json(), { evidence, answers }), routeOf(result, { evidence, answers }), name);
  };
  for (let start = 0; start < saved.length; start += 6) await Promise.all(saved.slice(start, start + 6).map(check));
});
