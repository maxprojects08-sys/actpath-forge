// The backlog X-ray's search: what Jira is asked for, what counts as a candidate, and what is left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiSignal, candidateJql } from '../src/xray/terms.js';
import { cleanKeys, countWorkItems, findCandidates, OWN_LABELS, readWorkItems, RUN_SIZE } from '../src/xray/search.js';

const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const issue = (key, summary, body = '', { labels = [], saved } = {}) => ({
  key, fields: { summary, description: body ? adf(body) : null, labels, updated: '2026-12-01T09:00:00.000+0100' },
  properties: saved ? { 'actpath-classification': { riskLabel: saved } } : {},
});
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
/** A Jira that answers the pages in turn, estimates `matches`, and remembers what the searches asked. */
const jira = (pages, matches = null) => {
  const asked = [];
  const request = async (path, init) => {
    if (String(path?.value ?? path).endsWith('/approximate-count')) return matches === null ? reply({}, 500) : reply({ count: matches });
    asked.push(JSON.parse(init.body));
    return reply(pages[Math.min(asked.length, pages.length) - 1]);
  };
  return { asked, request };
};

test('the search asks for words of AI and regulated uses, not for the risk property, and leaves the app\'s own items out', () => {
  const jql = candidateJql(OWN_LABELS);
  // Jira answers "aiActRisk IS EMPTY" next to a text search with almost nothing on a site older than the app.
  assert.doesNotMatch(jql, /aiActRisk/);
  assert.match(jql, /labels NOT IN \("actpath-plan", "actpath-incident"\)/);
  for (const term of ['text ~ "AI"', 'text ~ "\\"facial recognition\\""', 'text ~ "\\"künstliche Intelligenz\\""', 'text ~ "\\"intelligence artificielle\\""', 'text ~ "\\"inteligencia artificial\\""']) assert.ok(jql.includes(term), term);
  assert.match(jql, /ORDER BY updated DESC$/);
});

test('a text counts when it names AI or describes a regulated use, and the X-ray knows which of the two', () => {
  const says = (text) => aiSignal(text)?.saysAi ?? null;
  for (const text of ['Use AI to route tickets', 'We use ai tools for this', 'Train a machine-learning model', 'Wir nutzen eine KI, die Bewerber sortiert und bewertet.',
    'Nous utilisons une IA qui trie les CV pour les recruteurs.', 'Chatbot for the help centre', 'GPT-4o writes the summary']) assert.equal(says(text), true, text);
  for (const text of ['We buy a tool that reads CVs and ranks job applicants.', 'A webcam tool that scores how engaged, bored or stressed employees look on camera.',
    'Unlock the app with facial recognition', 'Proctoring for online exams', 'Credit scoring for new customers',
    'We buy a scoring service from a vendor that sets the credit limit of each new customer.']) assert.equal(says(text), false, text);
});

test('lookalikes and work that only talks about AI are no candidates', () => {
  for (const text of [
    "J'ai besoin d'un nouvel écran", 'Consegnare i documenti ai clienti', 'Redesign the IA of the settings menu for our users and test it with five people.',
    'Refactor user profile data', 'Order a monitor, model HP Z27n', 'Release candidate 2.4: screen for blockers',
    'The applicant form of our careers app does not work with a screen reader.', 'Recruiters type a score for each candidate by hand in the app.',
    'Show the interest rates next to the loan applications in the app.', 'The app rejects loan applications without an ID.',
    'Write a blog post that explains what the AI Act means for credit scoring.', 'Host webinars on AI', 'Hire a machine learning engineer', '', null,
  ]) assert.equal(aiSignal(text), null, String(text));
  // Making something with AI is not talk about AI.
  assert.ok(aiSignal('Write the blog post with AI'));
});

test('candidates leave out what is checked already, the app\'s own work items and lookalikes', async () => {
  const { request, asked } = jira([{ issues: [
    issue('A-1', 'AI chatbot'), issue('A-2', 'AI ranking', 'Ranks applicants', { saved: 'HIGH-RISK' }), issue('A-3', 'AI literacy duty', 'Train staff on AI', { labels: ['actpath-plan'] }),
    issue('A-4', 'AI incident', 'AI failed', { labels: ['actpath-incident'] }), issue('A-5', 'Upgrade the CRM', 'Score of the upgrade: 5'),
  ] }]);
  const found = await findCandidates({ request });
  assert.deepEqual(found.candidates, [{ key: 'A-1', summary: 'AI chatbot', updated: '2026-12-01' }]);
  assert.deepEqual([found.read, found.checked, found.nextPageToken, found.matches], [5, 1, null, null]);
  assert.deepEqual(asked[0].properties, ['actpath-classification']);
  assert.equal(asked.length, 1);
});

test('the search reads on until one run is full, then hands back the place to go on from', async () => {
  const page = (from, count) => Array.from({ length: count }, (_, i) => issue(`B-${from + i}`, 'AI chatbot'));
  const { request, asked } = jira([{ issues: page(1, 40), nextPageToken: 'two' }, { issues: page(41, 40), nextPageToken: 'three' }, { issues: page(81, 5) }], 85);
  const found = await findCandidates({ request });
  assert.equal(asked.length, 2);
  assert.ok(found.candidates.length >= RUN_SIZE);
  assert.deepEqual([found.nextPageToken, found.read, found.matches], ['three', 80, 85]);
  assert.equal(asked[1].nextPageToken, 'two');
  const rest = await findCandidates({ request, nextPageToken: found.nextPageToken });
  assert.deepEqual([rest.nextPageToken, rest.matches], [null, null]);
  assert.equal(asked[2].nextPageToken, 'three');
});

test('a slow Jira stops the paging before Forge stops the call', async () => {
  let clock = 0;
  const { request, asked } = jira([{ issues: [issue('C-1', 'AI chatbot')], nextPageToken: 'more' }]);
  const found = await findCandidates({ request: async (...args) => { clock += 13000; return request(...args); }, now: () => clock });
  assert.equal(asked.length, 1);
  // Jira gave no estimate here, which only leaves the number out.
  assert.deepEqual([found.nextPageToken, found.matches], ['more', null]);
});

test('search errors carry their status; a failed count only leaves the number out', async () => {
  await assert.rejects(findCandidates({ request: async () => reply({}, 403) }), (error) => error.status === 403 && /permission to search/.test(error.message));
  await assert.rejects(findCandidates({ request: async () => reply({}, 503) }), (error) => error.status === 503);
  assert.equal(await countWorkItems(async () => reply({}, 500)), null);
  assert.equal(await countWorkItems(async () => reply({ count: 48234 })), 48234);
});

test('only real work item keys reach the search, each once', async () => {
  assert.deepEqual(cleanKeys(['ab-1', 'AB-1', 'AB-2) OR project = SECRET', '', null, 7, 'X_Y-9'], 5), ['AB-1', 'X_Y-9']);
  assert.deepEqual(cleanKeys('AB-1', 5), []);
  assert.equal(cleanKeys(Array.from({ length: 40 }, (_, i) => `AB-${i + 1}`), 12).length, 12);
  const { request, asked } = jira([{ issues: [issue('AB-1', 'AI chatbot', 'Talks to @clients')] }]);
  const items = await readWorkItems(['AB-1', 'AB-2'], request);
  assert.equal(asked[0].jql, 'key IN (AB-1, AB-2)');
  assert.deepEqual([...items.keys()], ['AB-1']);
  assert.equal(items.get('AB-1').text, 'AI chatbot\n\nTalks to @clients');
  assert.equal((await readWorkItems([], request)).size, 0);
  assert.equal(asked.length, 1);
});
