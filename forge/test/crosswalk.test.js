import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DUTY_CROSSWALK, dutyCrosswalk } from '../src/legal/crosswalk.js';
import { buildDossier } from '../src/dossier/build.js';

const { nodes } = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));

test('crosswalk tags identify real graph duties and have reviewable sources', () => {
  const duties = new Set(nodes.filter((node) => node.label === 'Obligation').map(({ id }) => id));
  for (const [id, tags] of Object.entries(DUTY_CROSSWALK)) {
    assert.ok(duties.has(id), id);
    for (const tag of tags) {
      assert.match(tag.label, /^(ISO\/IEC 42001|GDPR Art\.) /);
      assert.match(tag.source, /^https:\/\/(www\.iso\.org|eur-lex\.europa\.eu)\//);
      assert.ok(tag.title);
      assert.equal(tag.needs_review, true);
    }
  }
  assert.deepEqual(dutyCrosswalk('undefined_duty'), []);
});

test('the published dossier begins with a draft notice and labels secondary references', () => {
  const stored = buildDossier({ page: { id: '42', title: 'Hiring', text: 'AI ranks candidates' }, request: {},
    result: { status: 'classified', system: { role: 'provider' }, verdict: { label: 'HIGH-RISK' },
      duties: [{ id: 'risk_management', article: 'Article 9', title: 'Risk management' }] } }).storage;
  assert.match(stored, /<strong>Annex IV technical documentation \(Draft for human review, not legal advice\)<\/strong>[\s\S]*<h2>Classification<\/h2>/);
  assert.match(stored, /Related references to review/);
  assert.match(stored, /GDPR Art\. 35/);
});
