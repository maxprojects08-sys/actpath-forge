// The words on the law timeline must stand for dates the legal graph really holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAW_DATES, lawStartsOn } from '../src/frontend/components/lawDates.js';

const { nodes } = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));
const dates = nodes.filter((node) => node.label === 'ApplicationDate');

test('every date on the timeline is the date of the provisions it names, under the law in force', () => {
  for (const [date, { nodes: ids }] of Object.entries(LAW_DATES)) {
    for (const id of ids) {
      const node = dates.find((candidate) => candidate.id === id);
      assert.ok(node, `${id} is in the legal graph`);
      assert.equal(node.date, date, id);
      assert.equal(node.valid_to, undefined, `${id} is not a date the Digital Omnibus replaced`);
      assert.equal(node.needs_review, false, id);
    }
  }
});

test('no date of the law in force is missing', () => {
  const named = Object.values(LAW_DATES).flatMap((entry) => entry.nodes).sort();
  assert.deepEqual(named, dates.filter((node) => !node.valid_to).map((node) => node.id).sort());
});

test('the words name what the legal graph says', () => {
  const words = (date) => lawStartsOn(date).replaceAll('\u00a0', ' ');
  assert.equal(words('2027-12-02'), 'High-risk uses (Annex III)');
  assert.match(dates.find((node) => node.id === 'date_annex_iii').title, /Annex III high-risk obligations/);
  assert.equal(words('2028-08-02'), 'High-risk products (Annex I)');
  assert.match(dates.find((node) => node.id === 'date_annex_i').title, /Annex I product high-risk rules/);
  assert.equal(lawStartsOn('2026-12-21'), null, 'an ordinary day says nothing');
});
