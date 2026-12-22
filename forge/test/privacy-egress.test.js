// What may leave Atlassian and what may be written where others can read it.
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

const written = [];
mock.module('@forge/kvs', { namedExports: { kvs: { get: async () => undefined, set: async (...args) => { written.push(args); }, delete: async () => {} } } });
const sent = [];
let understood = [];
const calls = [];
const answer = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
const ACCOUNT = '712020:5b1a0c3d-1111-2222-3333-444455556666';
const requestJira = async (path, options) => { calls.push({ path: String(path), options }); return answer({ id: '1', labels: [], fields: { labels: [] } }); };
const client = { requestJira, requestTeamworkGraph: async () => answer({}) };
mock.module('@forge/api', {
  defaultExport: { asUser: () => client, asApp: () => client, fetch: async (url, options) => { sent.push(JSON.parse(options.body)); return answer({ status: 'classified', verdict: { label: 'MINIMAL', triggers: [] }, system: { title: 'x', understood } }); } },
  namedExports: {
    route: (parts, ...values) => parts.reduce((out, part, i) => out + part + (i < values.length ? encodeURIComponent(values[i]) : ''), ''),
    fetch: async (url, options) => { sent.push(JSON.parse(options.body)); return answer({ status: 'classified', verdict: { label: 'MINIMAL', triggers: [] }, system: { title: 'x', understood } }); },
  },
});
const { buildRequest, classify, commentAdf, forAgent, masked, CACHE_TTL_MS } = await import('../src/actpath.js');
const { GRAPH_CONTEXT_HEADING } = await import('../src/frontend/components/model.js');

const flat = (node) => (node.text ?? '') + (node.content ?? []).map(flat).join('');

test('e-mail addresses, links and account ids are replaced, the sentence around them stays', () => {
  assert.equal(masked('Ask maria.puig@example.com. See https://acme.atlassian.net/wiki/spaces/HR/pages/1/CV-screening, then www.example.org/a?b=1!'),
    'Ask [email]. See [link], then [link]!');
  assert.equal(masked(`[~accountid:${ACCOUNT}] and ${ACCOUNT} decide`), '@person and @person decide');
  assert.equal(masked('[Click here](https://example.com/minimal) or <https://example.com>'), '[Click here]([link]) or <[link]>');
  const plain = 'Our AI (v2.1) ranks applicants @ 80%: see Article 5(1)(f), section 6.3. @person decides; ratio 712020:5.';
  assert.equal(masked(plain), plain);
  assert.equal(masked(null), '');
  const long = `${'a'.repeat(9000)}@${'b'.repeat(900)}`;
  const start = Date.now();
  masked(long); masked('https://'.repeat(1200)); masked('712020:'.repeat(1400));
  assert.ok(Date.now() - start < 500, 'a hostile text does not make the mask slow');
});

test('every request is built with the masked text', () => {
  const request = buildRequest({ title: 'Bot for hr@example.com', description: 'See https://x.example/Recruitment-CV-screening for a website chatbot.' });
  assert.deepEqual(request, { description: 'See [link] for a website chatbot.', title: 'Bot for [email]' });
});

test('cached answers expire in Forge storage after the time the app uses them', async () => {
  await classify(buildRequest({ description: 'We build a website chatbot.' }));
  assert.deepEqual(written.at(-1)[2], { ttl: { value: CACHE_TTL_MS / 3600000, unit: 'HOURS' } });
  assert.deepEqual(sent.at(-1), { description: 'We build a website chatbot.' });
});

const result = {
  status: 'classified', duty_count: 0, duties: [], disclaimer: 'x', system: { role: 'provider', annex_iii_points: [], understood: [] },
  verdict: { label: 'HIGH-RISK', plain_label: 'High-risk', why: 'Annex III.', triggers: [
    { quote: 'train the Scoring  model', provision: 'Article 6(2)' }, { quote: 'ranks job applicants for Project Falcon', provision: 'Annex III point 4(a)' }] },
};

test('the comment repeats the words of the work item itself, never the words of linked work', () => {
  const own = 'Train the scoring\nmodel for the new service.';
  const sentText = `${own}\n\n${GRAPH_CONTEXT_HEADING}\n- Epic: ranks job applicants for Project Falcon`;
  const text = flat(commentAdf(result, { ownText: own, sentText }));
  assert.match(text, /"…train the Scoring {2}model…" → Article 6\(2\)/);
  assert.doesNotMatch(text, /Falcon|job applicants/);
  assert.match(text, /Because of words in linked work, not repeated here because not everyone may see it → Annex III point 4\(a\)/);
  // Without linked work every quote is the item's own.
  assert.match(flat(commentAdf(result, { ownText: 'anything', sentText: 'anything' })), /ranks job applicants for Project Falcon/);
  assert.match(flat(commentAdf(result)), /ranks job applicants for Project Falcon/);
});

test('the agent still learns which words came from linked work when the item holds a link', async () => {
  const own = 'Train the scoring model, see https://x.example/spec.';
  const request = buildRequest({ description: `${own}\n\n${GRAPH_CONTEXT_HEADING}\n- Epic: ranks job applicants` });
  understood = [{ fact: 'Annex III 4(a)', phrase: 'ranks job applicants' }, { fact: 'AI system', phrase: 'scoring model' }];
  const out = forAgent(await classify(request), { kind: 'jira' }, request, { text: own });
  assert.deepEqual(out.system.understood.map(({ source }) => source), ['graph', 'text']);
});
