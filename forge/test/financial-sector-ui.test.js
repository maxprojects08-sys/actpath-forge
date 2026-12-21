import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { DutyList } = await importBundled('src/frontend/components/DutyList.jsx');
const { ClassifiedResult } = await importBundled('src/frontend/components/ResultView.jsx');
const note = {
  article: 'Article 17(4)', summary: 'Meet QMS through internal governance; points (g), (h) and (i) still apply.',
  quote: 'with the exception of paragraph 1, points (g), (h) and (i) of this Article',
  eurlex_url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02024R1689-20260727#art_17.par_4',
};
const authority = { article: 'Article 74(6)', summary: 'The relevant national authority responsible for financial supervision.',
  quote: 'in direct connection with the provision of those financial services.',
  eurlex_url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02024R1689-20260727#art_74.par_6' };
const duty = { id: 'provider_quality_management', title: 'Manage quality', summary: 'Keep a quality management system.',
  article: 'Article 17', eurlex_url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727#art_17', verified: true, in_force: true };
async function render(Component, props) {
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Component, props)); });
  return r;
}

test('duty list displays the financial rules and exact source only on annotated duties', async () => {
  const renderer = await render(DutyList, { duties: [{ ...duty, financial_sector_note: note }], dutyCount: 1, role: 'provider' });
  const text = JSON.stringify(renderer.toJSON());
  assert.ok(text.includes(note.summary) && text.includes(note.quote));
  assert.ok(renderer.root.findAll(n => n.type === 'Link').some(n => n.props.href === note.eurlex_url));
  const ordinary = await render(DutyList, { duties: [duty], dutyCount: 1, role: 'provider' });
  assert.ok(!JSON.stringify(ordinary.toJSON()).includes('Financial-sector rules'));
});

test('confirmed financial supervisor is visible with its citation without replacing duties', async () => {
  const result = { status: 'classified', verdict: { label: 'HIGH-RISK', plain_label: 'High-risk', legal_basis: ['Article 6(2)'] },
    system: { role: 'provider', understood: [] }, duties: [duty], duty_count: 1, citations: [], market_surveillance_authority: authority };
  const renderer = await render(ClassifiedResult, { result });
  const text = JSON.stringify(renderer.toJSON());
  assert.ok(text.includes(authority.summary) && text.includes(duty.title));
  assert.ok(renderer.root.findAll(n => n.type === 'Link').some(n => n.props.href === authority.eurlex_url));
});
