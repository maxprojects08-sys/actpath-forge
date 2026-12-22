// What the backlog X-ray says on screen: counts, order and sentences that stay true in every state of a run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANNEX_III } from '../src/legal/annex-iii.js';
import { ARTICLES } from '../src/legal/articles.js';
import {
  answerButtons, canAdd, groupOf, headline, isListed, lawOf, meaningOf, nextRun, nextRunSize, progressLine, restLine, RUN_SIZE, savedSummary, searchedLine,
  tally, TELLING_WORDS, unsaidLine, worstFirst,
} from '../src/frontend/features/xrayModel.js';

const { results } = JSON.parse(readFileSync(new URL('./fixtures/xray-run.json', import.meta.url)));
const finding = (label, more = {}) => ({ key: 'A-1', outcome: 'finding', label, role: 'deployer', dutyCount: 8, saysAi: true, ...more });
const clean = (text) => text.replace(/\s+/g, ' ');
const official = (code) => clean((ANNEX_III[code.replace('Annex III point ', '')] ?? ARTICLES[code]).text);

test('every law excerpt is cut from the official text, never written by us', () => {
  for (const [code, [first, last]] of Object.entries(TELLING_WORDS)) {
    const text = official(code === 'biometric_verification' ? 'Annex III point 1(a)' : code);
    const from = text.indexOf(first);
    assert.ok(from >= 0, `${code}: "${first}"`);
    assert.ok(text.indexOf(last, from) > from, `${code}: "${last}"`);
  }
  const provisions = [...Object.keys(ANNEX_III).map((point) => `Annex III point ${point}`), ...Object.keys(TELLING_WORDS).filter((code) => code.startsWith('Article'))];
  assert.ok(provisions.length >= 30);
  for (const provision of provisions) {
    const { text, url } = lawOf({ outcome: 'finding', quote: { provision } });
    assert.match(url, /^https:\/\/eur-lex\.europa\.eu\//, provision);
    const words = text.replace(/^…|…$/g, '');
    assert.ok(official(provision).includes(words), `${provision}: ${words}`);
    assert.ok(words.length <= 190, provision);
    // Never half a word.
    assert.match(official(provision).slice(official(provision).indexOf(words) + words.length), /^(?:$|[\s,;:.)’])/, `${provision}: ${words}`);
  }
});

test('the law is linked where the engine names it loosely, and left out next to "only general duties"', () => {
  assert.match(lawOf({ outcome: 'finding', quote: { provision: 'Article 53 (general-purpose AI model)' } }).text, /Providers of general-purpose AI models shall/);
  assert.match(lawOf({ outcome: 'finding', quote: { provision: 'Article 6(1) and Annex I' } }).text, /safety component/);
  assert.equal(lawOf({ outcome: 'finding', quote: { provision: 'Article 5' } }).provision, 'Article 5');
  assert.equal(lawOf({ outcome: 'general', quote: { provision: 'Article 50(1)' } }), null);
  assert.equal(lawOf({ outcome: 'finding' }), null);
  // The exception for logging in is the reason why only general duties apply, so it is shown.
  assert.match(lawOf({ outcome: 'general', questionId: 'biometric_verification', quote: { provision: 'Annex III point 1(a)' } }).text, /^…This shall not include .* claims to be/);
});

test('counts add up, and the headline names the worst that is true', () => {
  const counts = tally(results);
  const groups = counts.prohibited + counts.high + counts.gpai + counts.transparency + counts.question + counts.general;
  assert.equal(groups + counts.noAi + counts.skipped + counts.unreadable + counts.failed, results.length);
  assert.equal(counts.listed, results.filter(isListed).length);
  assert.equal(headline(counts, true), `${counts.listed} AI systems nobody has checked. ${counts.prohibited} should not ship as described.`);
  const say = (items, complete = true) => headline(tally(items), complete);
  assert.equal(say([finding('HIGH-RISK')]), '1 AI system nobody has checked. 1 looks high-risk.');
  assert.equal(say([finding('HIGH-RISK'), finding('HIGH-RISK')]), '2 AI systems nobody has checked. 2 look high-risk.');
  assert.equal(say([finding('TRANSPARENCY'), finding('GPAI')]), '2 AI systems nobody has checked. None looks prohibited or high-risk.');
  assert.equal(say([{ outcome: 'question', label: 'HIGH-RISK' }]), '1 AI system nobody has checked. It needs one answer from you.');
});

test('without a finding it says what was looked for, and never that the backlog is clear', () => {
  const general = { outcome: 'general' };
  assert.equal(headline(tally([general]), true), 'Nothing found beyond the general duties.');
  assert.equal(headline(tally([]), true), 'No unchecked AI system found.');
  assert.equal(headline(tally([general]), false), 'Nothing found so far.');
});

test('after adding, the headline no longer says that nobody checked them', () => {
  const [one, two] = [finding('PROHIBITED', { saved: true }), finding('HIGH-RISK')];
  assert.equal(headline(tally([one, two]), true), '1 of 2 AI systems found are now in the register.');
  assert.equal(headline(tally([one, { ...two, saved: true }]), true), 'All 2 AI systems found are now in the register.');
  assert.equal(headline(tally([one]), true), 'The AI system found is now in the register.');
});

test('the line about the search says how many were checked and how many wait', () => {
  const line = (more) => searchedLine({ total: 48234, checked: 57, candidates: 57, more: false, unread: null, seconds: 9, ...more });
  assert.equal(line(), 'Searched 48,234 work items in 9 seconds and ran the AI Act on the 57 that could involve AI.');
  assert.equal(line({ checked: 24 }), 'Searched 48,234 work items in 9 seconds and ran the AI Act on 24 of the 57 that could involve AI.');
  assert.equal(line({ checked: 60, candidates: 84, more: true, unread: 200 }), 'Searched 48,234 work items in 9 seconds and ran the AI Act on 60 of about 284 that could involve AI.');
  assert.equal(line({ checked: 60, candidates: 84, more: true }), 'Searched 48,234 work items in 9 seconds and ran the AI Act on the first 60 that could involve AI.');
  assert.equal(line({ total: null, checked: 1, candidates: 1, seconds: 1 }), 'Searched your Jira site in 1 second and ran the AI Act on the one that could involve AI.');
  assert.equal(line({ checked: 0, candidates: 0 }), 'Searched 48,234 work items. None that you can see describes AI without a result.');
  assert.equal(progressLine({ total: 48234, toCheck: 57, done: 24, found: 3 }), 'Searched 48,234 work items. Checking 57 that could involve AI: 24 done, 3 found.');
});

test('the next run: how many are left and what the button does', () => {
  const next = (more) => nextRun({ waiting: 0, failed: 0, more: false, unread: null, ...more });
  assert.equal(next(), null);
  assert.deepEqual(next({ waiting: 33 }), { line: '33 more work items could involve AI and are not checked yet.', button: 'Check the next 33' });
  assert.deepEqual(next({ waiting: 1 }), { line: '1 more work item could involve AI and is not checked yet.', button: 'Check the last one' });
  assert.deepEqual(next({ waiting: 100 }), { line: '100 more work items could involve AI and are not checked yet.', button: 'Check the next 60' });
  assert.deepEqual(next({ waiting: 20, more: true, unread: 220 }), { line: 'About 240 more work items could involve AI and are not checked yet.', button: 'Check the next 60' });
  assert.deepEqual(next({ waiting: 5, more: true, unread: 30 }), { line: 'About 35 more work items could involve AI and are not checked yet.', button: 'Check the rest' });
  assert.deepEqual(next({ more: true }), { line: 'More work items could involve AI and are not checked yet.', button: 'Check the rest' });
  assert.deepEqual(next({ failed: 4 }), { line: null, button: 'Check 4 again' });
  // The ones that failed are checked again with the next run, so both numbers count them.
  assert.deepEqual(next({ waiting: 6, failed: 8 }), { line: '14 more work items could involve AI and are not checked yet.', button: 'Check the next 14' });
  // A short rest is taken along, so nobody has to ask for "the next 3".
  assert.deepEqual([nextRunSize(63), nextRunSize(80), nextRunSize(81)], [63, 80, RUN_SIZE]);
});

test('what the numbers leave out is said plainly', () => {
  assert.equal(restLine(tally([{ outcome: 'general' }])), null);
  assert.equal(restLine(tally([{ outcome: 'no-ai' }, { outcome: 'failed' }, { outcome: 'failed' }, { outcome: 'unreadable' }])),
    'Not counted above: 1 says that no AI is in use; 1 could not be read, because it is gone or not visible to you; 2 could not be checked.');
  assert.equal(unsaidLine({ unsaid: 0 }), null);
  assert.match(unsaidLine({ unsaid: 1 }), /^1 of them never says “AI”/);
  assert.match(unsaidLine({ unsaid: 3 }), /^3 of them never say “AI”/);
});

test('each finding says what the verdict means, also when the role is open', () => {
  const answers = (build, use) => [{ facts: { role: 'provider' }, ...build }, { facts: { role: 'deployer' }, ...use }];
  const open = (label, build, use) => finding(label, { role: null, answers: answers(build, use) });
  assert.equal(meaningOf(finding('PROHIBITED')), 'Do not ship as described.');
  assert.equal(meaningOf(finding('HIGH-RISK')), 'Can ship once 8 duties are met.');
  assert.equal(meaningOf(open('HIGH-RISK', { label: 'HIGH-RISK', dutyCount: 20 }, { label: 'HIGH-RISK', dutyCount: 8 })), 'High-risk whoever builds it: 20 duties if you do, 8 if someone else does.');
  // Cars and other Section B products: no duty to count.
  assert.equal(meaningOf({ ...finding('HIGH-RISK'), dutyCount: 0 }), 'High-risk, under the approval rules of its own sector.');
  assert.equal(meaningOf(open('HIGH-RISK', { label: 'HIGH-RISK', dutyCount: 0 }, { label: 'HIGH-RISK', dutyCount: 0 })), 'High-risk whoever builds it, under the approval rules of its own sector.');
  assert.equal(meaningOf(open('TRANSPARENCY', { label: 'TRANSPARENCY', dutyCount: 2 }, { label: 'MINIMAL', dutyCount: 1 })), 'If you build it, people must be told. If someone else does, only general duties apply.');
  // Article 50(2) asks for a mark on the output, not for a notice to people.
  const marked = { dutyIds: ['ai_literacy', 'synthetic_content_marking'] };
  assert.equal(meaningOf(finding('TRANSPARENCY', marked)), 'Can ship if its output is marked as AI-made.');
  assert.equal(meaningOf(open('TRANSPARENCY', { label: 'TRANSPARENCY', dutyCount: 2, ...marked }, { label: 'MINIMAL', dutyCount: 1 })), 'If you build it, its output must be marked as AI-made. If someone else does, only general duties apply.');
  assert.equal(meaningOf(open('PROHIBITED', { label: 'PROHIBITED', dutyCount: 1 }, { label: 'PROHIBITED', dutyCount: 1 })), 'Do not ship as described, whoever builds it.');
  // A model provider has the same two duties under either answer.
  assert.equal(meaningOf({ ...open('GPAI', { label: 'GPAI', dutyCount: 2 }, { label: 'GPAI', dutyCount: 2 }), dutyCount: 2 }), 'Can ship once 2 duties are met, whoever builds it.');
  const fake = (...ids) => ({ label: 'TRANSPARENCY', dutyCount: 2, dutyIds: ['ai_literacy', ...ids] });
  assert.equal(meaningOf(open('TRANSPARENCY', fake('synthetic_content_marking'), fake('deepfake_disclosure'))), 'If you build it, its output must be marked as AI-made. If someone else does, people must be told.');
  assert.equal(meaningOf({ ...open('TRANSPARENCY', fake('ai_interaction_notice'), fake('ai_interaction_notice')), dutyIds: ['ai_literacy', 'ai_interaction_notice'] }), 'Can ship if people are told, whoever builds it.');
  assert.equal(meaningOf({ ...open('MINIMAL', { label: 'MINIMAL', dutyCount: 1 }, { label: 'MINIMAL', dutyCount: 1 }), outcome: 'general' }), 'Only general duties apply, whoever builds it.');
  assert.equal(meaningOf({ outcome: 'question', label: 'HIGH-RISK' }), 'Could be high-risk.');
  assert.deepEqual(answerButtons({ answers: answers({ answer: 'We build it, or have it built, under our name' }, { answer: 'We use an AI built by someone else' }) }).map(({ label }) => label), ['We build it', 'Someone else does']);
  assert.deepEqual(answerButtons({ answers: [{ answer: 'Yes, only that', facts: {} }] }).map(({ label }) => label), ['Yes, only that']);
});

test('only a settled verdict can go to the register', () => {
  assert.equal(canAdd(finding('HIGH-RISK')), true);
  assert.equal(canAdd(finding('HIGH-RISK', { saved: true })), false);
  assert.equal(canAdd(finding('TRANSPARENCY', { role: null, answers: [{ facts: { role: 'provider' } }] })), false);
  assert.equal(canAdd({ outcome: 'question', label: 'HIGH-RISK', role: 'deployer' }), false);
  assert.equal(canAdd({ outcome: 'general', answered: true, label: 'MINIMAL', role: 'deployer' }), true);
  assert.equal(canAdd({ outcome: 'general', answered: true }), false);
});

test('most serious first, open questions after the verdicts, then the newest', () => {
  const list = [
    { key: 'A-1', outcome: 'question', label: 'HIGH-RISK' }, finding('TRANSPARENCY', { key: 'A-2' }), finding('HIGH-RISK', { key: 'A-3', updated: '2026-01-01' }),
    finding('HIGH-RISK', { key: 'A-4', updated: '2026-12-01' }), finding('PROHIBITED', { key: 'A-5' }), { key: 'A-6', outcome: 'general', answered: true },
  ];
  assert.deepEqual(worstFirst(list).map(({ key }) => key), ['A-5', 'A-4', 'A-3', 'A-2', 'A-1', 'A-6']);
  assert.equal(groupOf(finding('PROHIBITED', { plainLabel: 'Possibly prohibited' })), 'prohibited');
});

test('the summary after adding counts only what this run wrote, and says what happened to the rest', () => {
  const partly = savedSummary([{ key: 'A-1', outcome: 'saved' }, { key: 'A-2', outcome: 'already' }, { key: 'A-3', outcome: 'failed', reason: 'You do not have permission.' },
    { key: 'A-4', outcome: 'changed', label: 'HIGH-RISK' }, { key: 'A-5', outcome: 'open' }, { key: 'A-6', outcome: 'saved', reason: 'The comment could not be written.' }]);
  assert.equal(partly.title, 'Added 2 of 6 to the register');
  assert.deepEqual(partly.lines, [
    'A-2 was not added, because it got a result in the meantime.',
    'A-3 was not added: You do not have permission.',
    'A-4 was not added: with its current text and linked work the verdict is High-risk. Open the work item to see it.',
    'A-5 was not added: one answer is missing. Open the work item to give it.',
    'A-6 is in the register, but not everything was written: The comment could not be written.',
  ]);
  assert.equal(savedSummary([{ key: 'A-1', outcome: 'saved' }]).title, 'Added A-1 to the register');
  assert.equal(savedSummary([{ key: 'A-1', outcome: 'saved' }, { key: 'A-2', outcome: 'saved' }]).title, 'Added all 2 to the register');
  assert.equal(savedSummary([{ key: 'A-1', outcome: 'failed' }]).title, 'Added 0 of 1 to the register');
  assert.deepEqual(savedSummary([{ key: 'A-1', outcome: 'failed' }]).lines, ['A-1 was not added: Jira did not save it.']);
});

test('a call that was cut off may have written: the summary says so and claims no more than it knows', () => {
  const cut = savedSummary([{ key: 'A-1', outcome: 'saved' }, { key: 'A-2', outcome: 'unanswered' }]);
  assert.deepEqual([cut.title, cut.unsure, cut.added], ['Added at least 1 of 2 to the register', true, 1]);
  assert.deepEqual(cut.lines, ['A-2 may be in the register: no answer came back. Add it again to be sure, nothing is written twice.']);
  assert.equal(savedSummary([{ key: 'A-2', outcome: 'unanswered' }]).title, 'Added 0 of 1 to the register');
});

test('"verdict, label and comment" is only claimed when all three were written', () => {
  assert.equal(savedSummary([{ key: 'A-1', outcome: 'saved' }, { key: 'A-2', outcome: 'failed' }]).complete, true);
  assert.equal(savedSummary([{ key: 'A-1', outcome: 'saved' }, { key: 'A-2', outcome: 'saved', reason: 'No label.' }]).complete, false);
  assert.equal(savedSummary([{ key: 'A-1', outcome: 'already' }]).complete, false);
});
