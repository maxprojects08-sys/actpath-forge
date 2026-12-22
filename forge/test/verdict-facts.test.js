// The helpers behind the verdict's header: the key facts, the fine's figures, the "because" line, the saved line and
// the plain words for what was read. Recorded engine answers, never made-up law.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  answeredSummary, daysBetween, daysLeft, factText, fineFigures, leadTrigger, legalLabel, optionNote, RISK_STYLES, savedResult, savedSummary, verdictFacts,
} from '../src/frontend/components/model.js';
import { penaltyFor } from '../src/legal/penalties.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const { cases } = JSON.parse(readFileSync(new URL('../engine/native-oracle.json', import.meta.url)));
const recorded = (name) => { const { result } = cases.find((c) => (c.name ?? c.id) === name); return result.body ?? result; };
const ids = (facts) => facts.map((f) => f.id);

test('a high-risk result gives the four key facts, counted from the given day', () => {
  const result = fixture('classified-high-risk');
  assert.deepEqual(verdictFacts(result, '2026-12-22'), [
    { id: 'role', label: 'Your role', value: 'Deployer', note: 'You use it' },
    { id: 'duties', label: 'Duties', value: '8', note: '1 in force now' },
    { id: 'date', label: 'Next date', value: '2 Dec 2027', note: '345 days left' },
    { id: 'fine', label: 'Maximum fine', value: '€15 million', note: 'for a breach, or 3% of turnover' },
  ]);
  // Without a day it repeats the number the check itself counted, so the panel never disagrees with the answer.
  assert.equal(verdictFacts(result).find((f) => f.id === 'date').note, `${result.next_deadline.days} days left`);
  assert.equal(verdictFacts(result, '2027-12-01').find((f) => f.id === 'date').note, 'tomorrow');
  assert.equal(verdictFacts(result, '2027-12-02').find((f) => f.id === 'date').note, 'today');
});

test('a provider sees the full number of duties, also when the list on screen is cut', () => {
  const result = recorded('spike-1');
  assert.ok(result.duties.length < result.duty_count);
  assert.deepEqual(verdictFacts(result).slice(0, 2), [
    { id: 'role', label: 'Your role', value: 'Provider', note: 'You build it' },
    { id: 'duties', label: 'Duties', value: String(result.duty_count), note: '1 in force now' },
  ]);
});

test('a banned practice shows the role and the fine only: the answer is to stop, not to comply by a date', () => {
  for (const name of ['spike-4', 'spike-5', 'city-social-scoring']) {
    const result = recorded(name);
    const facts = verdictFacts({ ...result, next_deadline: { date: '2027-12-02', days: 5 } });
    assert.deepEqual(ids(facts), ['role', 'fine'], name);
    assert.deepEqual(facts[1], { id: 'fine', label: 'Maximum fine', value: '€35 million', note: 'if confirmed, or 7% of turnover' });
  }
});

test('every other level leaves out the facts it has no data for, so no tile is ever empty', () => {
  for (const [result, expected] of [
    [fixture('classified-minimal'), ['role', 'duties']],
    // Outside the Act the role changes nothing, so there is nothing to put on a tile.
    [fixture('classified-out-of-scope'), []],
    [recorded('payment-fraud-detection'), ['role', 'duties']],
    [recorded('gpai-provider'), ['role', 'duties']],
    [recorded('spike-8'), ['role', 'duties', 'fine']],
    [recorded('spike-3'), []],
    [{ verdict: { label: 'HIGH-RISK' }, system: { role: 'importer' }, next_deadline: { date: 'soon' } }, ['fine']],
    [null, []],
  ]) {
    const facts = verdictFacts(result);
    assert.deepEqual(ids(facts), expected, result?.verdict?.label);
    for (const fact of facts) assert.ok(fact.label && fact.value && fact.note !== '' && !/undefined|null|NaN/.test(JSON.stringify(fact)), JSON.stringify(fact));
  }
});

test('the duty tile says how many apply now, in words that fit the number', () => {
  const duties = (now, later) => [...Array(now).fill({ in_force: true }), ...Array(later).fill({ applies_from: '2027-12-02' })];
  const note = (now, later) => verdictFacts({ verdict: { label: 'MINIMAL' }, duties: duties(now, later) }).find((f) => f.id === 'duties')?.note;
  assert.equal(note(0, 3), 'none in force yet');
  assert.equal(note(1, 7), '1 in force now');
  assert.equal(note(2, 0), 'all in force now');
  assert.equal(note(1, 0), 'in force now');
  assert.equal(note(0, 0), undefined);
  // A long list is cut by article number, which can cut a duty that applies already. Its dates still count it.
  const cut = { verdict: { label: 'HIGH-RISK' }, duty_count: 20, duties: duties(1, 11), provenance: { as_of: '2026-12-15' },
    deadlines: [{ date: '2025-02-02', duty_count: 1 }, { date: '2026-08-02', duty_count: 1 }, { date: '2027-12-02', duty_count: 18 }] };
  const cutNote = (today) => verdictFacts(cut, today).find((f) => f.id === 'duties').note;
  assert.equal(cutNote(), '2 in force now');
  assert.equal(cutNote('2027-12-02'), 'all in force now');
});

test('the fine on the tile is read from the sentence the Why tab shows, for every tier', () => {
  for (const [label, figures] of [
    ['HIGH-RISK', { amount: '€15 million', share: '3%' }],
    ['TRANSPARENCY', { amount: '€15 million', share: '3%' }],
    ['PROHIBITED', { amount: '€35 million', share: '7%' }],
    ['POSSIBLY PROHIBITED', { amount: '€35 million', share: '7%' }],
  ]) assert.deepEqual(fineFigures(penaltyFor({ label })), figures, label);
  assert.deepEqual(fineFigures({ text: 'Up to €7,500,000 or 1% of turnover' }), { amount: '€7,500,000', share: '1%' });
  assert.equal(fineFigures(penaltyFor({ label: 'MINIMAL' })), null);
  assert.equal(fineFigures({ text: 'No figure here' }), null);
});

test('the "because" line quotes the trigger that led to this level, not another one', () => {
  // spike-5 also has a quote about transparency (Article 50); the verdict rests on Article 5, wherever its quote stands in the list.
  const { verdict } = recorded('spike-5');
  const about50 = ({ provision }) => Number(/^Article 50/.test(provision));
  const transparencyFirst = { ...verdict, triggers: [...verdict.triggers].sort((a, b) => about50(b) - about50(a)) };
  assert.match(transparencyFirst.triggers[0].provision, /^Article 50/);
  assert.match(leadTrigger(transparencyFirst).provision, /^Article 5\(/);
  assert.match(leadTrigger(verdict).provision, /^Article 5\(/);
  assert.match(leadTrigger(fixture('classified-high-risk').verdict).provision, /^Annex III/);
  assert.match(leadTrigger(recorded('toy-notified-body').verdict).provision, /^Article 6\(1\)/);
  assert.equal(leadTrigger(fixture('classified-minimal').verdict), null);
  assert.equal(leadTrigger({ label: 'HIGH-RISK', triggers: [{ quote: 'chat', provision: 'Article 50(1)' }] }), null);
  assert.equal(leadTrigger(null), null);
});

test('the legal label reads as one line and keeps every word of its hedging', () => {
  assert.equal(legalLabel('Potential high-risk AI system \u2014 Article 6(2) and Annex III'), 'Potential high-risk AI system, Article 6(2) and Annex III');
  assert.equal(legalLabel('Potentially prohibited practice \u2014 Article 5'), 'Potentially prohibited practice, Article 5');
  assert.equal(legalLabel(null), '');
  // The level already stands above it in big words, so it is not said twice.
  assert.equal(legalLabel('Outside the AI Act: exclusively military use (Article 2(3))', 'Outside the AI Act'), 'Exclusively military use (Article 2(3))');
  assert.equal(legalLabel('Potential high-risk AI system', 'High-risk'), 'Potential high-risk AI system');
  for (const { result } of cases) {
    const label = (result.body ?? result).verdict?.plain_label;
    if (label) assert.equal(legalLabel(label).replace(/[^a-z]/gi, ''), label.replace(/[^a-z]/gi, ''));
  }
});

test('the saved line is short when nothing changed and names the saved level when the check says something else', () => {
  const saved = { riskLabel: 'HIGH-RISK', classifiedOn: '2026-12-01' };
  const says = (label) => ({ verdict: { label } });
  assert.deepEqual(savedSummary(saved, says('HIGH-RISK')), { differs: false, text: 'Saved on this work item on 1 Dec 2026' });
  assert.deepEqual(savedSummary(saved, says('MINIMAL'), 'page'), { differs: true, text: 'Saved on this page: High-risk, 1 Dec 2026. Save again to update it.' });
  assert.deepEqual(savedSummary({ riskLabel: 'PROHIBITED', plainLabel: 'Potentially prohibited practice' }, says('PROHIBITED')).text,
    'Saved on this work item: Possibly prohibited. Save again to update it.');
  assert.equal(savedSummary(null, says('MINIMAL')), null);
  assert.equal(savedSummary({}, says('MINIMAL')), null);
});

test('the saved line also names another role or number of duties for the same risk level', () => {
  const saved = { riskLabel: 'HIGH-RISK', role: 'deployer', dutyCount: 8, classifiedOn: '2026-12-01' };
  const shown = (role, count) => ({ verdict: { label: 'HIGH-RISK' }, system: { role }, duty_count: count });
  assert.deepEqual(savedSummary(saved, shown('deployer', 8)), { differs: false, text: 'Saved on this work item on 1 Dec 2026' });
  assert.deepEqual(savedSummary(saved, shown('provider', 20)), { differs: true, text: 'Saved on this work item: High-risk (deployer), 1 Dec 2026. Save again to update it.' });
  assert.deepEqual(savedSummary(saved, shown('deployer', 9)), { differs: true, text: 'Saved on this work item: High-risk (8 duties), 1 Dec 2026. Save again to update it.' });
  assert.equal(savedSummary({ ...saved, dutyCount: 1 }, shown('deployer', 0)).text, 'Saved on this work item: High-risk (1 duty), 1 Dec 2026. Save again to update it.');
  // A record from an older version may lack the role or the count: that alone is not a difference.
  assert.equal(savedSummary({ ...saved, role: null, dutyCount: null }, shown('provider', 20)).differs, false);
  // The record itself as the result on screen (while the text is read again) never differs from itself.
  for (const { result } of cases) {
    const answer = result.body ?? result;
    if (!answer.verdict?.label) continue;
    const record = { riskLabel: answer.verdict.label, plainLabel: answer.verdict.plain_label, role: answer.system?.role ?? null, dutyCount: answer.duty_count ?? 0 };
    assert.equal(savedSummary(record, savedResult(record)).differs, false, answer.verdict.plain_label);
    assert.equal(savedSummary(record, answer).differs, false, answer.verdict.plain_label);
  }
});

test('days are counted between calendar days and said the way people do', () => {
  assert.equal(daysBetween('2026-12-22', '2027-12-02'), 345);
  assert.equal(daysBetween('2026-12-22T23:59:00Z', '2026-12-23'), 1);
  assert.equal(daysBetween('soon', '2027-12-02'), null);
  assert.deepEqual([2, 1, 0, -3, undefined, NaN].map(daysLeft), ['2 days left', 'tomorrow', 'today', '3 days ago', null, null]);
});

test('what was read never shows as a raw key', () => {
  const seen = cases.flatMap(({ result }) => (result.body ?? result).system?.understood ?? []);
  assert.ok(seen.length > 20, 'the recorded answers hold enough facts to mean something');
  for (const { fact } of seen) {
    const shown = factText(fact);
    assert.match(shown, /^[A-Z]/, fact);
    assert.doesNotMatch(shown, /_|deployer is|uses gpai|annex i product/i, `${fact} -> ${shown}`);
  }
  assert.equal(factText('deployer is employer'), 'An employer uses it');
  assert.equal(factText('Article 5: social scoring'), 'Practice named in Article 5: social scoring');
  assert.equal(factText(null), '');
});

test('a choice says what it means only when the data has it', () => {
  const [provider, deployer] = fixture('needs-input-role').question.options;
  assert.equal(optionNote(provider), 'You would be the provider.');
  assert.equal(optionNote(deployer), 'You would be the deployer.');
  assert.match(optionNote({ facts: { annex_iii_points: ['4(a)'] } }), /^Annex III 4\(a\): “AI systems intended to be used for the recruitment/);
  assert.equal(optionNote({ facts: { annex_iii_points: [] } }), null);
  assert.equal(optionNote({ label: 'Yes', facts: { human_final_decision: true } }), null);
});

test('answers are shown back as statements, not as field names', () => {
  assert.deepEqual(answeredSummary({ role: 'deployer', ai_system: 'yes', real_system: 'yes', annex_i_product: false, scope_exclusion: 'none' }), [
    'Deployer (you use it)', 'The system learns or infers', 'The system is used, built or planned',
    'No notified body assesses the product', 'Also used for other purposes',
  ]);
  for (const line of answeredSummary({ annex_iii_points: ['4(a)'], human_final_decision: false, provides_gpai_model: true, scope_exclusion: '2(3)' })) {
    assert.doesNotMatch(line, /_/);
  }
});

test('every risk level has a bold tone for its icon tile, made of design tokens', () => {
  for (const [label, style] of Object.entries(RISK_STYLES)) {
    assert.match(style.solid, /^color\.background\..+\.bold$/, label);
    assert.match(style.onSolid, /^color\.icon\./, label);
  }
});
