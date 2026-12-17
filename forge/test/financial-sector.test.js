import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { BANK_SAMPLE, financialPanelRequest } from '../src/financialSector.js';
import { importBundled } from './support/bundle.js';

const sample = JSON.parse(readFileSync(new URL('./fixtures/classified-financial-sector.json', import.meta.url)));
const confirmation = { financial_sector: 'regulated_direct' };
let settings;
const requests = [];
const reply = (value) => ({ status: 200, ok: true, json: async () => value, text: async () => JSON.stringify(value) });
const client = () => ({
  requestJira: async () => reply({ key: 'AI-1', fields: {
    summary: BANK_SAMPLE.summary, project: { key: 'AI' }, labels: [],
    description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: BANK_SAMPLE.description }] }] },
  } }),
  requestConfluence: async () => reply({ id: '42', title: BANK_SAMPLE.summary,
    body: { storage: { value: '<p>' + BANK_SAMPLE.description + '</p>' } } }),
});
mock.module('@forge/api', {
  defaultExport: { asUser: client, asApp: client },
  namedExports: {
    route: (strings, ...values) => strings.reduce((part, next, i) => part + next + (values[i] ?? ''), ''),
    fetch: async (_url, init) => { requests.push(JSON.parse(init.body)); return reply(sample); },
  },
});
mock.module('@forge/kvs', { namedExports: { kvs: { get: async (key) => key === 'actpath-settings' ? settings : undefined } } });
class FakeResolver {
  constructor() { this.definitions = {}; }
  define(name, fn) { this.definitions[name] = fn; }
  getDefinitions() { return this.definitions; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });

const { setClassifyCache } = await import('../src/actpath.js');
const { resolver } = await import('../src/index.js');
const { normaliseSettings, DEFAULT_SETTINGS } = await import('../src/review.js');
const { ClassifiedResult } = await importBundled('src/frontend/components/ResultView.jsx');
const { SettingsView } = await importBundled('src/frontend/settings.jsx');
setClassifyCache(null);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test('financial guidance defaults off and stale answers cannot re-enable it', () => {
  const request = { description: BANK_SAMPLE.description, role: 'provider' };
  for (const raw of [undefined, { financialSectorEnabled: false }, { financialSectorEnabled: 'true' }]) {
    const off = normaliseSettings(raw);
    assert.deepEqual(off, DEFAULT_SETTINGS);
    assert.deepEqual(financialPanelRequest(request, off), request);
    assert.deepEqual(financialPanelRequest({ ...request, answers: confirmation }, off), request);
    assert.deepEqual(financialPanelRequest({ ...request, answers: { ...confirmation, human_final_decision: true } }, off),
      { ...request, answers: { human_final_decision: true } });
  }
});

test('both panels opt in from site settings and fetch every duty on confirmation', async () => {
  const context = { extension: { content: { id: '42' }, issue: { key: 'AI-1' } } };
  for (const resolverName of ['classifyIssue', 'classifyPage']) {
    settings = undefined;
    const run = async (payload) => {
      const result = await resolver[resolverName]({ context, payload });
      assert.equal(result.ok, true, result.error);
      return requests.at(-1);
    };
    const plain = await run({});
    assert.equal(plain.financial_sector_guidance, undefined);
    assert.match(plain.description, /Our bank builds/);
    settings = { financialSectorEnabled: true };
    assert.deepEqual(await run({}), { ...plain, financial_sector_guidance: true });
    assert.deepEqual(await run({ answers: confirmation }),
      { ...plain, answers: confirmation, financial_sector_guidance: true, all_duties: true });
  }
});

test('the setting saves explicit opt-in and offers a copyable, non-seeded example', async () => {
  let saved, renderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(SettingsView, {
    settings: DEFAULT_SETTINGS, onSave: async (value) => { saved = value; return { ok: true }; },
  })); });
  const control = renderer.root.find((node) => node.type === 'Toggle' && node.props.id === 'actpath-financial-sector');
  assert.equal(control.props.isChecked, false);
  await act(async () => { control.props.onChange(); });
  assert.ok(JSON.stringify(renderer.toJSON()).includes(BANK_SAMPLE.description));
  const save = renderer.root.find((node) => node.type === 'Button' && node.props.children === 'Save settings');
  await act(async () => { await save.props.onClick(); });
  assert.equal(saved.financialSectorEnabled, true);
});

test('duty notes and the qualified supervisor link to the source and reveal exact excerpts on demand', async () => {
  let renderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(ClassifiedResult, {
    result: sample, answers: confirmation,
  })); });
  const text = () => JSON.stringify(renderer.toJSON());
  assert.ok(text().includes('direct connection to financial services'));
  for (const note of [sample.market_surveillance_authority, ...sample.duties.map((duty) => duty.financial_sector_note)]) {
    assert.ok(text().includes(note.summary));
    assert.ok(!text().includes(note.quote));
    const show = renderer.root.find((n) => n.type === 'Button' && n.props.children === 'Read ' + note.article + ' text');
    await act(async () => { show.props.onClick(); });
    assert.ok(text().includes(note.quote));
    assert.ok(renderer.root.findAll((n) => n.type === 'Link' && n.props.href === note.eurlex_url && n.props.openNewTab).length);
  }
  assert.ok(text().includes(sample.market_surveillance_authority.exception_quote));
});
