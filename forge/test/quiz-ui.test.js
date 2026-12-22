// "Beat the law" on screen: a whole round as a player sees it, and what happens when the site totals fail or come late.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { CASES } from '../src/quiz/cases.js';
import { lawText, lawUrl } from '../src/quiz/law.js';
import { importBundled } from './support/bundle.js';

const { BeatTheLaw } = await importBundled('src/frontend/features/BeatTheLaw.jsx');
const { QuizCase } = await importBundled('src/frontend/features/QuizCase.jsx');
const text = (node) => (typeof node === 'string' ? node : (node?.children ?? []).map(text).join(' ')).replace(/\s+/g, ' ').trim();
const ORDER = ['banned', 'high-risk', 'tell-people', 'no-special-rules'];
const OPENING = ['staff-emotions', 'caller-emotions', 'smile-counter', 'fictitious-faces', 'live-shoplifter'].map((id) => CASES.find((item) => item.id === id));
const RIGHT = OPENING.map((item) => item.answer);
const site = { rounds: 14, share: 68, since: '2026-12-21', hardest: { name: 'Angry callers', wrong: 6, played: 8 } };

/** The game with its two resolvers; every call is kept. `finish` may return a promise to answer late. */
async function game(t, { open, counts, stats = async () => ({ ok: true, stats: { rounds: 0 } }), finish = async () => ({ ok: true, stats: { rounds: 1 } }) } = {}) {
  const calls = [];
  const invoke = (key, payload) => { calls.push({ key, payload }); return key === 'quizStats' ? stats() : finish(payload); };
  let view;
  await act(async () => { view = TestRenderer.create(React.createElement(BeatTheLaw, { invoke, open, counts })); });
  t.after(() => act(async () => view.unmount()));
  const button = (label) => view.root.findAllByType('Button').find((item) => text(item) === label);
  const press = async (label) => { assert.ok(button(label), `no button "${label}"`); await act(async () => { button(label).props.onClick(); }); };
  const option = (id) => view.root.findAllByType('Pressable').find((item) => item.props.testId === `actpath-quiz-${id}`);
  const choose = (id) => act(async () => { option(id).props.onClick(); });
  const playRound = async (answers) => {
    for (const [index, id] of answers.entries()) { await choose(id); await press(index < 4 ? 'Next case' : 'See the score'); }
  };
  return { view, calls, button, press, option, choose, playRound, shown: () => text(view.root), sent: () => calls.filter(({ key }) => key === 'quizFinish') };
}

test('closed: the title, one sentence and Play, and the totals of the site once there are enough rounds', async (t) => {
  const fresh = await game(t);
  assert.match(fresh.shown(), /^Beat the law Can you spot a banned AI\? Five cases from the European Commission’s guidelines, one minute\. You 0 The law 0 Play$/);
  const played = await game(t, { stats: async () => ({ ok: true, stats: site }) });
  assert.ok(played.shown().includes('Played 14 times on this site since 21 Dec 2026, 68% right. Most people get “Angry callers” wrong.'));
  assert.equal(played.sent().length, 0);
});

test('open: the first case is on screen at once, and the next round shows other cases', async (t) => {
  const { view, press, playRound, shown } = await game(t, { open: true });
  assert.match(shown(), /Case 1 of 5/);
  const asked = () => text(view.root.findAllByType('Heading').find((item) => item.props.as === 'h3'));
  assert.equal(asked(), OPENING[0].text);
  await playRound(RIGHT);
  assert.match(shown(), /You beat the law 5 to 0/);
  await press('Play again');
  assert.ok(!OPENING.some((item) => item.text === asked()));
});

test('where nobody counts the rounds, nothing is asked or said about totals', async (t) => {
  const { calls, playRound, shown } = await game(t, { open: true, counts: false });
  await playRound(RIGHT);
  assert.match(shown(), /You beat the law 5 to 0/);
  assert.doesNotMatch(shown(), /counts rounds|totals|could not be added/);
  assert.deepEqual(calls, []);
});

test('a question shows the case and four answers that do not give anything away', async (t) => {
  const { view, press, shown, option } = await game(t);
  await press('Play');
  assert.match(shown(), /Case 1 of 5/);
  assert.equal(text(view.root.findAllByType('Heading').find((item) => item.props.as === 'h3')), OPENING[0].text);
  assert.deepEqual(view.root.findAllByType('Pressable').map((item) => item.props.testId.replace('actpath-quiz-', '')), ORDER);
  assert.match(text(option('banned')), /^Banned Not allowed in the EU$/);
  assert.match(text(option('tell-people')), /^Tell people Allowed, if people know it is AI$/);
  assert.doesNotMatch(shown(), /Right|Next case|EUR-Lex|Based on|Change one detail/);
  for (const id of ORDER) assert.ok(!option(id).props.isDisabled);
});

test('the answer: right or not in words, why, the law, one changed detail, the source, then the next case', async (t) => {
  const { view, press, choose, shown, option } = await game(t);
  await press('Play');
  await choose('banned');
  const [first] = OPENING;
  const parts = ['No special rules', 'Point for you', 'Right. This is banned.', first.why, 'What the law says', `“${first.law.quote}”`, 'Article 5(1)(f) on EUR-Lex',
    'Change one detail', first.flip.text, 'High-risk', 'Based on the Commission guidelines on prohibited AI practices , paragraph 254', 'Next case'];
  let from = 0;
  for (const part of parts) {
    const at = shown().indexOf(part, from);
    assert.ok(at >= 0, `"${part}" is missing or comes too early`);
    from = at + part.length;
  }
  assert.match(shown(), /You 1 The law 0/);
  assert.equal(view.root.findAllByType('Link').find((item) => /EUR-Lex/.test(text(item))).props.href, lawUrl('Article 5(1)(f)'));
  // The chosen button keeps the keyboard focus, so it must not be switched off; the others are.
  assert.deepEqual(ORDER.map((id) => Boolean(option(id).props.isDisabled)), [false, true, true, true]);

  await press('Next case');
  assert.match(shown(), /Case 2 of 5/);
  await choose('banned');
  assert.match(shown(), /Point for the law Not this time\. This is high-risk\. Customers are not at work/);
  assert.match(text(option('banned')), /Your answer/);
  assert.match(text(option('high-risk')), /Right answer/);
  assert.match(shown(), /You 1 The law 1/);
});

test('a screen reader hears the answer: the live region is there before it, and holds only the verdict and the reason', async (t) => {
  const { view, press, choose } = await game(t);
  await press('Play');
  const live = () => view.root.findAll((node) => node.type === 'Box' && node.props.role === 'status');
  assert.deepEqual(live().map(text), ['']);
  await choose('high-risk');
  assert.deepEqual(live().map(text), [`Point for the law Not this time. This is banned. ${OPENING[0].why}`]);
});

test('the score: one line per case, what Article 4 asks, and that nobody is counted by name', async (t) => {
  const { calls, playRound, press, shown, sent } = await game(t);
  await press('Play');
  await playRound(['banned', 'banned', 'no-special-rules', 'tell-people', 'high-risk']);
  assert.match(shown(), /You beat the law 3 to 2 A close one\. Two cases got past you\. ActPath gets all five right from the same words, by rules and without a language model\./);
  assert.ok(shown().includes('Call centre staff You said Banned so does the law'));
  assert.ok(shown().includes('Angry callers You said Banned the law says High-risk'));
  assert.ok(shown().includes('The shoplifter You said High-risk the law says Banned'));
  assert.ok(shown().includes(lawText('Article 4(1)').replace(/^1\. /, '')));
  assert.match(shown(), /Article 4 has applied since 2 February 2025 to every organisation that provides or uses AI in the EU\. Every round helps train your team\./);
  assert.match(shown(), /ActPath counts rounds, never who played\. The totals of your site appear after five rounds\./);
  assert.doesNotMatch(shown(), /could not be added|undefined|NaN/);
  assert.deepEqual(sent().map(({ payload }) => payload), [{ answers: OPENING.map(({ id }, index) => (
    { id, answer: ['banned', 'banned', 'no-special-rules', 'tell-people', 'high-risk'][index] })) }], 'sent once: ids and answers, nothing else');
  assert.equal(calls.length, 2);

  await press('Close');
  assert.match(shown(), /Can you spot a banned AI\?/);
});

test('the dates of Article 4 are the ones of the legal graph', async (t) => {
  const { nodes } = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));
  const date = (id) => new Date(nodes.find((node) => node.id === id).effective_date)
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const { press, playRound, shown } = await game(t);
  await press('Play');
  await playRound(RIGHT);
  assert.ok(shown().includes(`Article 4 has applied since ${date('date_article4')} `));
  assert.ok(shown().includes(`wording in force since ${date('date_article4_amended')}`));
});

test('every score has its headline', async (t) => {
  for (const [points, headline] of [[0, 'The law wins 5 to 0'], [2, 'The law wins 3 to 2'], [3, 'You beat the law 3 to 2'], [5, 'You beat the law 5 to 0']]) {
    const { playRound, press, shown } = await game(t);
    await press('Play');
    await playRound(OPENING.map((item, index) => (index < points ? item.answer : item.flip.answer)));
    assert.ok(shown().includes(headline), headline);
  }
});

test('Play again deals five other cases', async (t) => {
  const { press, playRound, view, choose } = await game(t);
  await press('Play');
  await playRound(RIGHT);
  await press('Play again');
  const texts = [];
  for (let at = 0; at < 5; at += 1) {
    texts.push(text(view.root.findAllByType('Heading').find((item) => item.props.as === 'h3')));
    await choose('banned');
    if (at < 4) await press('Next case');
  }
  assert.ok(texts.every((shown) => !OPENING.some((item) => item.text === shown)), texts.join(' | '));
});

test('Close is on every open screen and ends the round; the next one has other cases', async (t) => {
  const { press, choose, shown, button, sent, playRound } = await game(t);
  assert.ok(!button('Close'), 'nothing to close yet');
  await press('Play');
  await choose('banned');
  await press('Close');
  assert.match(shown(), /Can you spot a banned AI\?.* You 0 The law 0 Play$/);
  assert.equal(sent().length, 0, 'a round that was not finished is not counted');
  await press('Play');
  assert.match(shown(), /Case 1 of 5 .*You 0 The law 0/);
  assert.ok(!OPENING.some((item) => shown().includes(item.text)));
  await playRound(['banned', 'banned', 'banned', 'banned', 'banned']);
  await press('Close');
  assert.match(shown(), /Can you spot a banned AI\?/);
  assert.equal(sent().length, 1);
});

test('the first round of a site is the opening one, also for a player who is faster than the totals', async (t) => {
  const first = async (stats) => {
    const { press, shown } = await game(t, { stats });
    await press('Play');
    return shown().includes(OPENING[0].text);
  };
  assert.ok(await first(async () => ({ ok: true, stats: { rounds: 0 } })));
  assert.ok(await first(() => new Promise(() => {})), 'the totals are still on their way');
  const later = [];
  for (let i = 0; i < 12; i += 1) later.push(await first(async () => ({ ok: true, stats: { rounds: 3 } })));
  assert.ok(later.includes(false), 'after that the cases are drawn at random');
});

test('a double click counts once: the first answer stays, and the round is sent once', async (t) => {
  const { press, option, sent, shown } = await game(t);
  await press('Play');
  for (const [index, id] of RIGHT.entries()) {
    const other = option(ORDER.find((answer) => answer !== id));
    const first = option(id);
    await act(async () => { first.props.onClick(); other.props.onClick(); first.props.onClick(); });
    await act(async () => { first.props.onClick(); });
    assert.match(shown(), new RegExp(`You ${index + 1} The law 0`));
    await press(index < 4 ? 'Next case' : 'See the score');
  }
  assert.equal(sent().length, 1);
  assert.match(shown(), /You beat the law 5 to 0/);
});

test('without the totals the game still works, and a round that was not counted is said to be', async (t) => {
  for (const failure of [async () => { throw new Error('bridge'); }, async () => ({ ok: false, error: 'storage' })]) {
    const { press, choose, shown, view } = await game(t, { stats: failure, finish: failure });
    assert.doesNotMatch(shown(), /Played|undefined/);
    await press('Play');
    for (let at = 0; at < 5; at += 1) {
      const now = text(view.root.findAllByType('Heading').find((item) => item.props.as === 'h3'));
      await choose(CASES.find((item) => item.text === now).answer);
      await press(at < 4 ? 'Next case' : 'See the score');
    }
    assert.match(shown(), /You beat the law 5 to 0/);
    assert.match(shown(), /This round could not be added to the totals of your site\. Your score is not affected\./);
  }
});

test('an answer that comes late belongs to its own round', async (t) => {
  const waiting = [];
  const { press, playRound, shown } = await game(t, { finish: () => new Promise((done) => { waiting.push(done); }) });
  await press('Play');
  await playRound(RIGHT);
  assert.doesNotMatch(shown(), /could not be added/, 'nothing is claimed while it is being counted');
  await press('Play again');
  await act(async () => { waiting[0]({ ok: false }); });
  assert.match(shown(), /Case 1 of 5/);
  await playRound(['banned', 'banned', 'banned', 'banned', 'banned']);
  assert.doesNotMatch(shown(), /could not be added/, 'the failure was about the round before');
  await act(async () => { waiting[1]({ ok: true, stats: site }); });
  assert.match(shown(), /Played 14 times on this site since 21 Dec 2026, 68% right\. .* These totals can go with your AI literacy records\./);
});

test('in every case the marked text reads like the case, and the marked words are the deciding ones', async (t) => {
  for (const item of CASES) {
    let view;
    await act(async () => {
      view = TestRenderer.create(React.createElement(QuizCase, { item, chosen: 'banned', nextLabel: 'Next case', onChoose: () => {}, onNext: () => {} }));
    });
    t.after(() => act(async () => view.unmount()));
    const words = view.root.findAll((node) => node.type === 'Inline' && node.props.testId === 'actpath-quiz-marked')[0].findAllByType('Box');
    assert.equal(words.map(text).join(' '), item.text);
    const marked = words.filter((word) => word.props.xcss.backgroundColor).map(text).join(' ');
    assert.equal(marked.replace(/[.,]$/, ''), item.clue);
    assert.ok(text(view.root).includes(item.answer === 'no-special-rules' ? 'The rule it stays clear of' : 'What the law says'));
  }
});
