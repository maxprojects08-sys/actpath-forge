// classify() caches answers in app storage by a hash of the request, so the panel, save and byline reuse them.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

let posts = 0;
let hang = null;
let answer = () => ({ status: 'classified', verdict: { label: 'MINIMAL' } });
mock.module('@forge/api', {
  defaultExport: {},
  namedExports: {
    route: (s) => s.join(''),
    fetch: async (_url, init) => {
      posts += 1;
      if (hang) {
        hang();
        return new Promise((_, reject) => { init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
      }
      const body = answer();
      return { ok: true, status: 200, text: async () => JSON.stringify(body) };
    },
  },
});

const { classify, classifyCacheKey, setClassifyCache, CACHE_TTL_MS } = await import('../src/actpath.js');
const store = new Map();
setClassifyCache({ get: async (k) => store.get(k), set: async (k, v) => { store.set(k, v); } });

test('the same request is answered from the cache; a different one, a fresh one or an expired one is not', async () => {
  posts = 0; store.clear();
  const request = { description: 'A chatbot answers customers.', answers: { role: 'deployer', a: 1 } };
  await classify(request, { now: 1000 });
  await classify({ answers: { a: 1, role: 'deployer' }, description: 'A chatbot answers customers.' }, { now: 2000 });
  assert.equal(posts, 1, 'key order does not matter');
  await classify({ ...request, answers: { role: 'provider' } }, { now: 2000 });
  assert.equal(posts, 2, 'different answers are a different question');
  await classify(request, { now: 3000, fresh: true });
  assert.equal(posts, 3, '"Check again" skips the cache');
  await classify(request, { now: 3000 + CACHE_TTL_MS + 1 });
  assert.equal(posts, 4, 'entries expire');
  assert.ok([...store.keys()].every((k) => /^classify:v1:[0-9a-f]{64}$/.test(k)), 'only a hash of the text is stored as the key');
  assert.notEqual(classifyCacheKey({ answers: { x: 1 } }), classifyCacheKey({ answers: { x: 2 } }));
});

test('errors and unknown answers are not cached, and a broken store never breaks a check', async () => {
  posts = 0; store.clear();
  answer = () => ({ status: 'weird' });
  await classify({ description: 'x' }, { now: 1 });
  assert.equal(store.size, 0);
  answer = () => ({ status: 'classified', verdict: { label: 'MINIMAL' } });
  setClassifyCache({ get: async () => { throw new Error('down'); }, set: async () => { throw new Error('down'); } });
  const out = await classify({ description: 'y' }, { now: 1 });
  assert.equal(out.status, 'classified');
});

test('the cache never keeps the title the API derived from the text; a cached answer gets the caller title back', async () => {
  posts = 0; store.clear();
  setClassifyCache({ get: async (k) => store.get(k), set: async (k, v) => { store.set(k, v); } });
  answer = () => ({ status: 'classified', verdict: { label: 'HIGH-RISK' },
    system: { title: 'Zorblax ranks job applicants for Quintessa', role: 'deployer', understood: [{ fact: 'Annex III 4(a)', phrase: 'job applicants' }] } });
  const fresh = await classify({ description: 'Zorblax ranks job applicants for Quintessa recruiters.' }, { now: 1 });
  assert.equal(fresh.system.title, 'Zorblax ranks job applicants for Quintessa', 'the live answer is unchanged');
  const stored = JSON.stringify([...store.values()]);
  assert.ok(!stored.includes('Zorblax') && !stored.includes('Quintessa'), 'no sentence of the text is stored');
  const cached = await classify({ description: 'Zorblax ranks job applicants for Quintessa recruiters.' }, { now: 2 });
  assert.equal(posts, 1);
  assert.equal(cached.system.title, null, 'a text-only request gets no title from the cache');
  assert.equal(cached.system.role, 'deployer');
  await classify({ title: 'PLAT-1 Ranking', description: 'Zorblax ranks job applicants.' }, { now: 3 });
  const again = await classify({ title: 'PLAT-1 Ranking', description: 'Zorblax ranks job applicants.' }, { now: 4 });
  assert.equal(again.system.title, 'PLAT-1 Ranking', 'a panel request gets its own summary back');
});

// ---- Inside Forge's limit: a panel's call is stopped after 25 s, whatever it is doing ---------------------------------

test('a check only takes the time Forge has left: linked work read slowly before it shortens the first try and the retry', async (t) => {
  const { withTimeLimit } = await import('../src/actpath.js');
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 22) });
  setClassifyCache(null);
  const started = Date.now();
  let asked = [];
  // A service that is starting up: every request stays open until ActPath gives up on it.
  hang = () => { asked.push(Date.now() - started); };
  t.after(() => { hang = null; });
  /** Run `work` while the clock moves in steps of 100 ms; resolves with the error and when it came. */
  const outcome = async (work) => {
    let error;
    let done = false;
    const running = work().catch((reason) => { error = reason; }).finally(() => { done = true; });
    for (let i = 0; !done && i < 600; i++) { await new Promise(setImmediate); if (!done) t.mock.timers.tick(100); }
    await running;
    return { error, at: Date.now() - started };
  };
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

  // Reading the work item and its linked work took 11.3 s, the worst case of the Teamwork Graph and its fallback.
  const slow = await outcome(() => withTimeLimit(async () => { await wait(11300); return classify({ description: 'x' }); }));
  assert.equal(slow.error.code, 'api_timeout', 'the panel gets its own words and a retry button, not a timeout of Forge');
  assert.ok(slow.at <= 24000, `gave up after ${slow.at} ms, Forge stops at 25000`);
  assert.equal(asked.length, 1, 'a second try that cannot finish is not sent');

  // Nothing slow before the check: the first try and the retry both keep their usual time.
  asked = [];
  t.mock.timers.setTime(started);
  const usual = await outcome(() => withTimeLimit(() => classify({ description: 'x' })));
  assert.equal(usual.error.code, 'api_timeout');
  assert.deepEqual(asked, [0, 12000]);
  assert.ok(usual.at <= 24000);

  // An agent action has 55 s, so nothing is shortened there.
  asked = [];
  t.mock.timers.setTime(started);
  await outcome(async () => { await wait(11300); return classify({ description: 'x' }); });
  assert.deepEqual(asked, [11300, 23300]);
});
