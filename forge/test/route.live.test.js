// The route map against the engine itself. Skipped unless ACTPATH_LIVE_URL is set:
//   uvicorn api.index:app --port 8765 &  ACTPATH_LIVE_URL=http://localhost:8765 node --test test/route.live.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { routeOf } from '../src/frontend/features/route.js';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';

const base = process.env.ACTPATH_LIVE_URL;
const skip = base ? false : 'ACTPATH_LIVE_URL is not set';
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));

async function classify(name, body) {
  const response = await fetch(`${base}/api/forge/classify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(response.status, 200, name);
  return response.json();
}

/** Three at a time: enough to be quick, few enough for an engine that others use too. */
async function threeAtATime(items, run) {
  for (let start = 0; start < items.length; start += 3) await Promise.all(items.slice(start, start + 3).map(run));
}

test('the engine still draws every saved map', { skip }, async () => {
  const files = readdirSync(new URL('./fixtures/', import.meta.url)).filter((file) => /^route-.*\.json$/.test(file));
  const saved = files.flatMap((file) => (file === 'route-cases.json' ? Object.entries(read(`./fixtures/${file}`)) : [[file, read(`./fixtures/${file}`)]]));
  assert.ok(saved.length >= 30, `${saved.length} saved answers`);
  await threeAtATime(saved, async ([name, { title, description, text, linkedText, role, answers, result }]) => {
    // Linked work travels under its own heading in the same text, as describeWithContext in src/twg/context.js sends it.
    const body = text ? { description: `${text}\n\n${GRAPH_CONTEXT_HEADING}\n${linkedText}`, role } : { title, description, role, ...(answers ? { answers } : {}) };
    const evidence = text ? { text, linkedText, hasLinkedWork: true } : { text: `${title}\n\n${description}`, hasLinkedWork: false };
    assert.deepEqual(routeOf(await classify(name, body), { evidence, answers }), routeOf(result, { evidence, answers }), name);
  });
});

// Texts nobody wrote with this map in mind: the repository's own evaluation sets. Every tenth one, or all of them with
// ACTPATH_ALL_TEXTS=1.
test('on the evaluation texts, the map tells what the engine decided and quotes only what is written', { skip }, async (t) => {
  const texts = [
    ...['intake_stress_300', 'intake_dev2_187', 'qa_user_phrasings'].flatMap((name) => read(`../../tests/${name}.json`).cases),
    ...read('../eval/attacks.json').attacks.map(({ description, ...rest }) => ({ ...rest, text: description })),
  ].filter((_, index) => process.env.ACTPATH_ALL_TEXTS || index % 10 === 0);
  const cites = { ai: 'Article 3(1)', scope: 'Article 2', banned: 'Article 5(1)', product: 'Article 6(1)', use: 'Annex III', exception: 'Article 6(3)', notice: 'Article 50', model: 'Article 53' };
  let [maps, quotes] = [0, 0];
  await threeAtATime(texts, async ({ id, text, role = 'deployer' }) => {
    const result = await classify(id, { description: text, role });
    const route = routeOf(result, { evidence: { text, hasLinkedWork: false } });
    assert.ok(route, `${id}: a map for ${result.status}`);
    maps += 1;
    const words = route.stations.flatMap((station) => station.matches.flatMap((match) => match.words.map(({ parts }) => parts.map((part) => part.text).join(''))));
    for (const quote of words) assert.ok(text.includes(quote), `${id}: “${quote}” is in the text`);
    quotes += words.length;
    if (!result.verdict) return assert.equal(route.stations[route.decidedAt].state, 'asked', id);
    if (cites[route.start]) assert.ok(result.verdict.legal_basis.some((basis) => basis.startsWith(cites[route.start])), `${id}: ${cites[route.start]} in ${result.verdict.legal_basis}`);
    assert.equal(parseInt(route.end.duties[0], 10) || 0, result.duty_count, `${id}: duties`);
    // The map may show a few more words around the same phrase.
    for (const { quote } of result.verdict.triggers) assert.ok(words.some((shown) => shown.includes(quote)), `${id}: “${quote}” is on the map`);
  });
  t.diagnostic(`${maps} texts, ${quotes} quotes`);
});
