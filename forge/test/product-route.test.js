import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { buildDossier, esc } from '../src/dossier/build.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { PagePanel } = await importBundled('src/frontend/page-panel.jsx');
const { ClassificationView } = await importBundled('src/frontend/components/ResultView.jsx');
const load = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
// Compact excerpts of actual classify responses. Only the first two duties and citations are stored.
const { medical, choice, motor, historical } = load('./fixtures/product-routes.json');
const text = (node) => typeof node === 'string' ? node : Array.isArray(node)
  ? node.map(text).join(' ') : node ? text(node.children) : '';
const button = (renderer, label) => renderer.root.findAll((n) => n.type === 'Button' && text(n.children) === label)[0];
const page = { id: '42', title: 'Product design' };

test('the real page panel opts in, asks once, preserves the answer for the dossier and shows sector law', async () => {
  const calls = [];
  const { product_route: _route, ...initial } = motor;
  globalThis.__invoke = async (key, payload) => {
    calls.push({ key, payload });
    if (key === 'warmUp' || key === 'pageState') return { ok: true };
    if (key === 'createDossier') return { ok: true, fingerprint: 'example', title: page.title, url: '/example' };
    const selection = payload.answers?.annex_i_act;
    return { ok: true, pageId: page.id, title: page.title, result: selection === 'check' ? choice : selection ? motor : initial };
  };
  let renderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(PagePanel)); });
  assert.deepEqual(calls.find((c) => c.key === 'classifyPage').payload, {});
  await act(async () => { await button(renderer, 'Check the Annex I product law').props.onClick(); });
  assert.match(text(renderer.toJSON()), /Which Annex I law/);
  const select = renderer.root.find((n) => n.type === 'Select' && n.props.inputId === 'actpath-product-choice');
  assert.equal(select.props.value.value, '');
  assert.equal(button(renderer, 'Continue').props.isDisabled, true);
  await act(async () => { select.props.onChange(choice.question.options[1]); });
  await act(async () => { await button(renderer, 'Continue').props.onClick(); });
  assert.deepEqual(calls.filter((c) => c.key === 'classifyPage').at(-1).payload.answers, { annex_i_act: '19' });
  assert.match(text(renderer.toJSON()), /Regulation \(EU\) 2019\/2144/);
  assert.doesNotMatch(text(renderer.toJSON()), /AI literacy, may still apply|Maximum fine|Strict duties apply/);
  assert.match(text(renderer.toJSON()), /Article 109 amends this sector law/);
  await act(async () => { await button(renderer, 'Read the exact legal text').props.onClick(); });
  for (const q of motor.product_route.quotes) assert.ok(text(renderer.toJSON()).includes(q.text));
  await act(async () => { await button(renderer, 'Create system dossier').props.onClick(); });
  assert.deepEqual(calls.find((c) => c.key === 'createDossier').payload.answers, { annex_i_act: '19' });
});

test('Section A and B use verbatim graph text, the backend date, links and the right dossier banner', () => {
  const { nodes } = load('../../data/ai_act.json');
  for (const [result, required] of [[medical, true], [motor, false]]) {
    const { product_route: route } = result;
    const dossier = buildDossier({ page, request: {}, result });
    assert.equal(dossier.required, required);
    assert.equal(dossier.storage.includes('Article 11(1) requires'), required);
    assert.ok(dossier.storage.includes(esc(route.act)));
    assert.ok(dossier.storage.includes(esc(route.applies_from)));
    assert.ok(dossier.storage.includes(esc(route.date_url)));
    for (const q of route.quotes) {
      assert.ok(nodes.some((n) => n.source_url === q.url && n.verbatim_text === q.text && n.article === q.article));
      assert.ok(dossier.storage.includes(esc(q.text)));
      assert.ok(dossier.storage.includes(esc(q.url)));
    }
  }
});

test('a later date cannot be guessed and an unknown product cannot produce an Annex IV obligation', () => {
  const draft = buildDossier({ page, request: {}, result: historical });
  assert.ok(!draft.required);
  assert.match(draft.storage, /No matching edition/);
  assert.match(draft.storage, /2027-08-02/);
  assert.doesNotMatch(draft.storage, /Regulation \(EU\) 2017\/745|2028-08-02/);
  const dual = { ...historical, product_route: { ...historical.product_route, separate_annex_iii: true } };
  assert.ok(buildDossier({ page, request: {}, result: dual }).required);
});

test('product control absent from ordinary Annex III, provider quotations render in both panels', async () => {
  for (const kind of ['issue', 'page']) {
    const render = async (result) => {
      let renderer;
      const state = { view: { kind: 'result', result }, answers: {}, answer() {} };
      await act(async () => { renderer = TestRenderer.create(React.createElement(ClassificationView, { state, kind })); });
      return renderer;
    };
    const ordinary = await render(load('./fixtures/classified-high-risk.json'));
    assert.equal(button(ordinary, 'Check the Annex I product law'), undefined);
    const renderer = await render(medical);
    assert.match(text(renderer.toJSON()), /Annex I, Section A, point 11: Medical devices/);
    await act(async () => { button(renderer, 'Read the exact legal text').props.onClick(); });
    for (const q of medical.product_route.quotes) assert.ok(text(renderer.toJSON()).includes(q.text));
  }
});
