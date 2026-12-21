// "Beat the law": the site-wide totals, rounds that finish at the same moment, and the two resolvers.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { ActPathError } from '../src/actpath.js';
import { CASES } from '../src/quiz/cases.js';
import { scoreRound } from '../src/quiz/round.js';
import { siteStats, withRound } from '../src/quiz/totals.js';

/** App storage as Forge offers it: every call is a trip over the network, so calls of other rounds slip in between. */
class Storage {
  data = new Map();
  fail = () => false;
  async get(key) { await this.trip('get', key); return structuredClone(this.data.get(key)); }
  async set(key, value, options) {
    await this.trip('set', key, value);
    if (options?.keyPolicy === 'FAIL_IF_EXISTS' && this.data.has(key)) throw new Error('KEY_ALREADY_EXISTS');
    this.data.set(key, structuredClone(value));
  }
  async delete(key) { await this.trip('delete', key); this.data.delete(key); }
  async trip(...call) {
    await new Promise((done) => { setImmediate(done); });
    if (this.fail(...call)) throw new Error('storage is not available');
  }
}
let site = new Storage();
mock.module('@forge/kvs', { namedExports: { kvs: Object.fromEntries(['get', 'set', 'delete'].map((name) => [name, (...args) => site[name](...args)])) } });
const { addRound, readTotals } = await import('../src/quiz/store.js');
const { defineQuizResolvers } = await import('../src/quiz/resolvers.js');

const TOTALS = 'quiz:v1:totals';
const LOCK = 'quiz:v1:lock';
/** Answers to five cases, the first `right` of them right. */
const answers = (right, from = 0) => CASES.slice(from, from + 5).map((item, index) => ({
  id: item.id, answer: index < right ? item.answer : item.flip.answer,
}));
const score = (right, from) => scoreRound(answers(right, from));
/** A clock that moves only when a round waits. */
const clock = (start) => { let time = start; return { now: () => time, wait: async (ms) => { time += ms; } }; };
const DAY = Date.parse('2026-12-21T09:30:00Z');

test('totals count rounds, right answers and every case, and keep the first and the last day', () => {
  let totals = withRound(undefined, score(3), '2026-12-21');
  totals = withRound(totals, score(5), '2026-12-24');
  assert.deepEqual({ ...totals, cases: null }, { rounds: 2, right: 8, first: '2026-12-21', last: '2026-12-24', cases: null });
  assert.deepEqual(totals.cases[CASES[0].id], { played: 2, wrong: 0 });
  assert.deepEqual(totals.cases[CASES[4].id], { played: 2, wrong: 1 });
});

test('the totals are shown from five rounds on, with the case that most people get wrong', () => {
  let totals;
  for (let round = 1; round <= 4; round += 1) totals = withRound(totals, score(4), '2026-12-21');
  assert.deepEqual(siteStats(undefined), { rounds: 0 });
  assert.deepEqual(siteStats(totals), { rounds: 4 }, 'with four rounds a number could still be pinned on somebody');
  totals = withRound(totals, score(3), '2026-12-22');
  assert.deepEqual(siteStats(totals), { rounds: 5, share: 76, since: '2026-12-21', hardest: { name: CASES[4].name, wrong: 5, played: 5 } });
});

test('a case is called hard only when most answers to it were wrong, and it was played often enough', () => {
  const stats = (cases) => siteStats({ rounds: 9, right: 20, first: '2026-12-21', last: '2026-12-21', cases }).hardest;
  const [a, b, c] = CASES;
  assert.equal(stats({ [a.id]: { played: 4, wrong: 2 } }), null, 'half of them is not most');
  assert.equal(stats({ [a.id]: { played: 2, wrong: 2 } }), null, 'two answers are too few');
  assert.equal(stats({ [a.id]: { played: 4, wrong: 3 }, [b.id]: { played: 5, wrong: 4 }, [c.id]: { played: 5, wrong: 1 } }).name, b.name);
  assert.equal(stats({ 'case-of-an-older-version': { played: 9, wrong: 9 } }), null);
});

test('25 rounds that finish at the same moment are all counted', async () => {
  const store = new Storage();
  await Promise.all(Array.from({ length: 25 }, (_, index) => addRound(score(index % 6, index % 4), { store, wait: () => store.trip() })));
  const totals = await readTotals(store);
  assert.equal(totals.rounds, 25);
  assert.equal(totals.right, Array.from({ length: 25 }, (_, index) => index % 6).reduce((a, b) => a + b));
  assert.equal(Object.values(totals.cases).reduce((sum, { played }) => sum + played, 0), 125);
  assert.deepEqual([...store.data.keys()], [TOTALS], 'the lock is gone');
});

test('a lock left behind by a stopped round is taken over by exactly one of the rounds that wait', async () => {
  const store = new Storage();
  await store.set(LOCK, { token: 'stopped', at: DAY - 31_000 });
  await Promise.all(Array.from({ length: 8 }, () => addRound(score(2), { store, now: () => DAY, wait: () => store.trip() })));
  assert.equal((await readTotals(store)).rounds, 8);
  assert.equal(store.data.has(LOCK), false);
});

test('a round waits for one that is still being counted, and gives up after ten seconds without changing anything', async () => {
  const store = new Storage();
  const { now, wait } = clock(DAY);
  await store.set(LOCK, { token: 'busy', at: DAY });
  await assert.rejects(addRound(score(2), { store, now, wait }), (error) => error instanceof ActPathError && error.status === 503);
  assert.ok(now() - DAY >= 10_000 && now() - DAY < 11_000);
  assert.equal(await readTotals(store), undefined);
  assert.equal((await store.get(LOCK)).token, 'busy');

  await store.delete(LOCK);
  assert.equal((await addRound(score(2), { store, now, wait })).rounds, 1);
});

test('a storage error is passed on, and the next round is counted as usual', async () => {
  const store = new Storage();
  store.fail = (call, key) => call === 'set' && key === TOTALS;
  await assert.rejects(addRound(score(2), { store }), /storage is not available/);
  store.fail = () => false;
  assert.equal((await addRound(score(2), { store })).rounds, 1);
});

test('a lock whose confirmation got lost still belongs to its round, which is counted once', async () => {
  const store = new Storage();
  const set = store.set.bind(store);
  let lost = false;
  store.set = async (...args) => { await set(...args); if (args[0] === LOCK && !lost) { lost = true; throw new Error('response lost'); } };
  assert.equal((await addRound(score(2), { store })).rounds, 1);
  assert.equal(lost, true);
});

const resolvers = {};
defineQuizResolvers({ define: (key, handler) => { resolvers[key] = handler; } }, { panelFailure: (error) => ({ ok: false, error: error.message, status: error.status }) });
/** The request of a real player; reading who it is fails the test. */
const request = (payload) => ({ payload, get context() { throw new Error('the quiz must not look at who plays'); } });

test('quizFinish scores the round itself and stores totals only', async () => {
  site = new Storage();
  const payload = { answers: answers(2).map((given) => ({ ...given, right: true, note: 'Jane Doe' })), score: { right: 5 }, accountId: '5b10ac8d82e05b22cc7d4ef5', name: 'Jane Doe' };
  const done = await resolvers.quizFinish(request(payload));
  assert.equal(done.ok, true);
  assert.equal(done.score.right, 2, 'the score sent by the browser is ignored');
  assert.deepEqual(done.stats, { rounds: 1 });
  assert.deepEqual([...site.data.keys()], [TOTALS]);
  const { first, last, ...stored } = site.data.get(TOTALS);
  assert.match(first, /^\d{4}-\d{2}-\d{2}$/, 'a day, no time');
  assert.equal(last, first);
  const played = CASES.slice(0, 5).map(({ id }, index) => [id, { played: 1, wrong: index < 2 ? 0 : 1 }]);
  assert.deepEqual(stored, { rounds: 1, right: 2, cases: Object.fromEntries(played) }, 'nothing else is kept');

  for (let round = 2; round <= 5; round += 1) await resolvers.quizFinish(request({ answers: answers(4) }));
  const { ok, stats } = await resolvers.quizStats(request());
  assert.equal(ok, true);
  assert.deepEqual([stats.rounds, stats.share, stats.since], [5, 72, first]);
});

test('quizFinish refuses what is not a finished round and stores nothing', async () => {
  site = new Storage();
  const round = answers(5);
  for (const payload of [undefined, null, {}, { answers: 'all right' }, { answers: round.slice(0, 4) }, { answers: [...round.slice(0, 4), round[0]] },
    { answers: [...round.slice(0, 4), { id: '__proto__', answer: 'banned' }] }, { score: { right: 5 } }]) {
    const refused = await resolvers.quizFinish(request(payload));
    assert.deepEqual([refused.ok, refused.status], [false, 400], JSON.stringify(payload));
  }
  assert.equal(site.data.size, 0);
});

test('a site without storage gets an answer that says so, not a crash', async () => {
  site = new Storage();
  site.fail = () => true;
  assert.equal((await resolvers.quizStats(request())).ok, false);
  site = new Storage();
  assert.deepEqual(await resolvers.quizStats(request()), { ok: true, stats: { rounds: 0 } });
});
