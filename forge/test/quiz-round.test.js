// "Beat the law": which cases a round shows and how it is scored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES } from '../src/quiz/cases.js';
import { ANSWERS, ROUND_SIZE, caseById, dealRound, scoreRound } from '../src/quiz/round.js';

/** A repeatable random generator (mulberry32), so that a failure can be looked at again. */
const seeded = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** `count` rounds in a row, as one player sees them. */
const rounds = (seed, count, options = {}) => {
  const random = seeded(seed);
  let seen = [];
  return Array.from({ length: count }, () => {
    const dealt = dealRound(seen, { random, ...options });
    seen = dealt.seen;
    return dealt.cases;
  });
};
const SEEDS = Array.from({ length: 400 }, (_, seed) => seed);
const has = (round, answer) => round.some((item) => item.answer === answer);

test('every round holds five different cases with a banned, a high-risk and a harmless one', () => {
  for (const seed of SEEDS) {
    for (const round of [...rounds(seed, 9), ...rounds(seed, 9, { opening: true })]) {
      assert.equal(new Set(round.map(({ id }) => id)).size, ROUND_SIZE);
      for (const answer of ['banned', 'high-risk', 'no-special-rules']) assert.ok(has(round, answer), `seed ${seed}: no ${answer}`);
    }
  }
});

test('no case comes back in four rounds, and never in two rounds in a row', () => {
  for (const seed of SEEDS) {
    for (const played of [rounds(seed, 12), rounds(seed, 12, { opening: true })]) {
      assert.equal(new Set(played.slice(0, 4).flat()).size, 4 * ROUND_SIZE, `seed ${seed}`);
      for (let i = 1; i < played.length; i += 1) assert.ok(!played[i].some((item) => played[i - 1].includes(item)), `seed ${seed}, round ${i + 1}`);
    }
  }
});

test('the first round on a new site is the one with the look-alikes, and only the first', () => {
  const [first, second] = rounds(1, 2, { opening: true });
  assert.deepEqual(first.map(({ id }) => id), ['staff-emotions', 'caller-emotions', 'smile-counter', 'fictitious-faces', 'live-shoplifter']);
  assert.notDeepEqual(second.map(({ id }) => id), rounds(2, 2, { opening: true })[1].map(({ id }) => id), 'the next ones are random');
});

test('neither the position nor one and the same answer beats the law', () => {
  const played = SEEDS.flatMap((seed) => rounds(seed, 4));
  for (const { id } of ANSWERS) {
    const at = Array.from({ length: ROUND_SIZE }, (_, index) => played.filter((round) => round[index].answer === id).length);
    const each = at.reduce((sum, value) => sum + value, 0) / ROUND_SIZE;
    for (const value of at) assert.ok(Math.abs(value - each) < 0.2 * each, `${id} by position: ${at.join(' ')}`);
    const right = played.reduce((sum, round) => sum + round.filter((item) => item.answer === id).length, 0) / played.length;
    assert.ok(right < 2, `always "${id}" gives ${right.toFixed(2)} points a round`);
  }
});

const right = (cases) => cases.map(({ id, answer }) => ({ id, answer }));

test('a round is scored from the case ids and the answers', () => {
  const [round] = rounds(3, 1);
  assert.equal(scoreRound(right(round)).right, 5);
  const wrong = right(round).map((given) => ({ ...given, answer: ANSWERS.find(({ id }) => id !== given.answer).id }));
  assert.equal(scoreRound(wrong).right, 0);
  const mixed = scoreRound([...right(round).slice(0, 3), ...wrong.slice(3)]);
  assert.deepEqual([mixed.right, mixed.total], [3, 5]);
  assert.deepEqual(mixed.cases[4], { id: round[4].id, answer: wrong[4].answer, correct: round[4].answer, right: false });
  assert.equal(caseById(round[4].id), round[4]);
});

test('anything that is not a finished round has no score', () => {
  const round = right(CASES.slice(0, ROUND_SIZE));
  const last = (given) => [...round.slice(0, 4), given];
  const nonsense = {
    nothing: undefined, null: null, text: 'banned', number: 5, object: { ...round }, empty: [], 'four answers': round.slice(0, 4),
    'six answers': right(CASES.slice(0, 6)), 'a repeated case': last(round[0]), 'an unknown case': last({ id: 'no-such-case', answer: 'banned' }),
    'a built-in name as case': last({ id: 'constructor', answer: 'banned' }), 'an unknown answer': last({ id: round[4].id, answer: 'maybe' }),
    'no answer': last({ id: round[4].id }), 'a list as answer': last({ id: round[4].id, answer: ['banned'] }),
    'a list as case': last({ id: [round[4].id], answer: 'banned' }), 'an empty place': last(null), 'an array with holes': Object.assign([], { length: 5 }),
  };
  for (const [what, answers] of Object.entries(nonsense)) assert.equal(scoreRound(answers), null, what);
  // A score that is sent along is not even looked at.
  assert.equal(scoreRound(round.map((given) => ({ ...given, answer: 'tell-people', right: true, correct: 'tell-people' }))).right, 0);
});
