// T76: Annex I product route in the panel, the dossier and the request (admin opt-in, off by default).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const graph = new Map(JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url))).nodes.map((n) => [n.id, n]));

const bodies = [];
mock.module('@forge/api', {
  defaultExport: {},
  namedExports: {
    route: (s) => s.join(''),
    fetch: async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return { ok: true, status: 200, text: async () => JSON.stringify({ status: 'classified', verdict: { label: 'MINIMAL' } }) };
    },
  },
});
const { classify, setClassifyCache, setOptInSettings, forAgent } = await import('../src/actpath.js');
const { normaliseSettings } = await import('../src/review.js');
const { ProductRoute, actName } = await importBundled('src/frontend/components/ProductRoute.jsx');
const { ClassifiedResult } = await importBundled('src/frontend/components/ResultView.jsx');
const { buildDossier } = await importBundled('src/dossier/build.js');
const { answeredSummary } = await importBundled('src/frontend/components/model.js');
setClassifyCache(null);

async function render(Component, props) {
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Component, props)); });
  return r;
}
const textOf = (r) => JSON.stringify(r.toJSON());
const exact = (part) => {
  const node = graph.get(part.source_node_id);
  assert.equal(part.quote, node.verbatim_text.trim());
  assert.equal(part.eurlex_url, node.source_url);
};

test('the backend fixtures quote Article 43(3), Article 11(2) and Article 2(2) word for word', () => {
  const a = fixture('classified-product-route-a').product_route;
  assert.equal(a.section, 'A');
  assert.equal(a.act.point, 11);
  assert.ok(graph.get('text_anx_i').verbatim_text.includes(`11. ${a.act.title}`));
  exact(a.conformity); exact(a.documentation);
  assert.equal(a.application_date.date, graph.get(a.application_date.source_node_id).effective_date);
  const b = fixture('classified-product-route-b');
  assert.equal(b.duty_count, 0);
  exact(b.product_route.scope);
  const asked = fixture('needs-input-annex-i-act');
  assert.equal(asked.question.id, 'annex_i_act');
  assert.equal(asked.question.options.at(-1).value, 'none');
});

test('short act names keep the number and the subject', () => {
  const a = fixture('classified-product-route-a').product_route.act.title;
  assert.equal(actName(a), 'Regulation (EU) 2017/745 on medical devices');
  assert.equal(actName('Directive 2009/48/EC of the European Parliament and of the Council of 18 June 2009 on the safety of toys'),
    'Directive 2009/48/EC on safety of toys');
  assert.equal(actName('something else'), 'something else');
});

test('Section A: the panel names the product law, the date, the conformity route and single documentation', async () => {
  const result = fixture('classified-product-route-a');
  const r = await render(ClassifiedResult, { result });
  const text = textOf(r);
  assert.match(text, /Product route: Annex I, Section A/);
  assert.match(text, /point 11: Regulation \(EU\) 2017\/745 on medical devices/);
  assert.match(text, /2 Aug 2028|August 2028|2028/);
  const links = r.root.findAll((n) => n.type === 'Link').map((n) => n.props.href);
  assert.ok(links.includes(result.product_route.conformity.eurlex_url) && links.includes(result.product_route.documentation.eurlex_url));
  assert.ok(text.includes('single set of technical documentation'));
});

test('Section B: the panel quotes Article 2(2) and says no AI Act conformity assessment is run', async () => {
  const route = fixture('classified-product-route-b').product_route;
  const text = textOf(await render(ProductRoute, { route }));
  assert.match(text, /Section B/);
  assert.match(text, /does not run an AI Act conformity assessment/);
  assert.match(text, /Articles 102 to 112/);
  assert.match(text, /point 18/);
  assert.equal((await render(ProductRoute, { route: null })).toJSON(), null);
});

test('the dossier gets a product route section only when the result has one', () => {
  const page = { id: '1', title: 'ECG rhythm analysis', text: 'x' };
  const withRoute = buildDossier({ page, request: { role: 'provider' }, result: fixture('classified-product-route-a') });
  assert.match(withRoute.storage, /<h2>Product route \(Annex I, Section A\)<\/h2>/);
  assert.match(withRoute.storage, /Article 43\(3\)/);
  assert.match(withRoute.storage, /Article 11\(2\)/);
  const without = buildDossier({ page, request: { role: 'provider' }, result: fixture('classified-high-risk') });
  assert.ok(!without.storage.includes('Product route'));
});

test('the admin opt-in adds annex_i_route; off by default; the agent and summaries carry the route', async () => {
  bodies.length = 0;
  setOptInSettings(async () => ({}));
  await classify({ description: 'x' });
  setOptInSettings(async () => ({ productRouteEnabled: true }));
  await classify({ description: 'x' });
  setOptInSettings(async () => ({ productRouteEnabled: true, financialSectorEnabled: true }));
  await classify({ description: 'x' });
  assert.deepEqual(bodies, [{ description: 'x' }, { description: 'x', annex_i_route: true },
    { description: 'x', financial_sector_rules: true, annex_i_route: true }]);
  assert.equal(normaliseSettings({}).productRouteEnabled, undefined);
  assert.equal(normaliseSettings({ productRouteEnabled: true }).productRouteEnabled, true);
  const out = forAgent(fixture('classified-product-route-a'), 'page', { description: 'x' }, { text: 'x' });
  assert.equal(out.productRoute.act.point, 11);
  assert.deepEqual(answeredSummary({ annex_i_act: '11' }), ['Annex I product law: point 11']);
  assert.deepEqual(answeredSummary({ annex_i_act: 'none' }), ['Annex I product law: not confirmed']);
});
