// The law on one work item, against the engine's real answers (fixtures/xray-engine.json, recorded from the local
// engine): what becomes a finding, what is asked, what is only counted, and the words shown for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildRequest } from '../src/actpath.js';
import { quoteAround } from '../src/frontend/features/sentence.js';
import { checkWorkItem } from '../src/xray/check.js';

const { issues, answers } = JSON.parse(readFileSync(new URL('./fixtures/xray-engine.json', import.meta.url)));
const item = (key) => { const { summary, body } = issues.find((issue) => issue.key === key); return { summary, body, text: [summary, body].filter(Boolean).join('\n\n') }; };
/** The recorded engine: an unknown request is a change in what the check sends, so it fails loudly. */
const engine = () => {
  const asked = [];
  const classify = async (request) => {
    asked.push(request);
    const answer = answers[JSON.stringify(request)];
    assert.ok(answer, `not recorded: ${JSON.stringify(request)}`);
    return answer;
  };
  return { asked, helpers: { classify, buildRequest } };
};
const words = ({ before, phrase, after }) => `${before}[${phrase}]${after}`;

test('a possibly prohibited practice is found although nobody wrote "AI"', async () => {
  const { helpers, asked } = engine();
  const found = await checkWorkItem(item('HR-214'), helpers);
  assert.equal(found.outcome, 'finding');
  assert.equal(found.label, 'PROHIBITED');
  assert.match(found.plainLabel, /Potentially/);
  assert.equal(found.saysAi, false);
  assert.equal(found.quote.provision, 'Article 5(1)(f)');
  assert.equal(words(found.quote), 'We buy a tool that watches employees through their webcam in calls and scores how engaged, [bored] or stressed they look, so managers can see who is motivated.');
  assert.equal(asked.length, 1);
});

test('a high-risk finding carries the role the text gives, its duties and the Annex III words', async () => {
  const found = await checkWorkItem(item('HR-209'), engine().helpers);
  assert.deepEqual([found.outcome, found.label, found.role, found.dutyCount, found.quote.provision, found.answers], ['finding', 'HIGH-RISK', 'deployer', 8, 'Annex III point 4(a)', undefined]);
  assert.match(words(found.quote), /ranks \[job applicants\] so recruiters/);
});

test('when the text does not say who builds the AI, both roles are checked and the serious one is on top', async () => {
  const { helpers, asked } = engine();
  const found = await checkWorkItem(item('SALES-28'), helpers);
  assert.equal(found.outcome, 'finding');
  assert.equal(found.label, 'TRANSPARENCY');
  assert.equal(found.role, null);
  assert.deepEqual(found.answers.map(({ facts, label }) => [facts.role, label]), [['provider', 'TRANSPARENCY'], ['deployer', 'MINIMAL']]);
  // The phrase also stands in the title; the sentence in the description says what the system does.
  assert.equal(words(found.quote), 'Create an AI-powered [chatbot] to handle common client inquiries and provide instant responses.');
  assert.deepEqual(asked.map(({ role }) => role), [undefined, 'provider', 'deployer']);
});

test('logging in with a face is asked, not called high-risk: Annex III point 1(a) leaves verification out', async () => {
  const { helpers } = engine();
  const asked = await checkWorkItem(item('CX-10'), helpers);
  assert.equal(asked.outcome, 'question');
  assert.match(asked.question, /only confirm that people are who they claim to be/);
  assert.deepEqual(asked.answers.map(({ facts }) => facts), [{ annex_iii_points: [] }, { annex_iii_points: ['1(a)'] }]);
  assert.equal((await checkWorkItem(item('CX-10'), helpers, asked.answers[0].facts)).outcome, 'general');
  const no = await checkWorkItem(item('CX-10'), helpers, asked.answers[1].facts);
  assert.deepEqual([no.outcome, no.label, no.quote.provision], ['finding', 'HIGH-RISK', 'Annex III point 1(a)']);
});

test('work that only mentions AI is counted, not listed, and costs one check', async () => {
  for (const key of ['SALES-11', 'LEO-47']) {
    const { helpers, asked } = engine();
    assert.equal((await checkWorkItem(item(key), helpers)).outcome, 'general', key);
    assert.equal(asked.length, 1, key);
  }
});

test('people making posts and videos about AI are not a system that generates content', async () => {
  const text = 'Campaign about automation\n\nWe explain our AI work. This includes creating engaging posts, infographics, and videos.';
  const trigger = { phrase: 'creating engaging posts, infographics, and videos' };
  // The same words stand under the marking duty of a provider and, when they inform the public, under the one of a deployer.
  const classify = async ({ role }) => (role
    ? { status: 'classified', system: { role }, verdict: { label: 'TRANSPARENCY', triggers: [{ ...trigger, provision: role === 'deployer' ? 'Article 50(4)' : 'Article 50(2)' }] }, duty_count: 2 }
    : { status: 'needs_input', system: { role: null, understood: [{ fact: 'generates synthetic content', phrase: trigger.phrase }] },
      question: { id: 'role', options: [{ label: 'We build it', facts: { role: 'provider' } }, { label: 'We use it', facts: { role: 'deployer' } }] } });
  const [summary, body] = text.split('\n\n');
  assert.equal((await checkWorkItem({ summary, body, text }, { classify, buildRequest })).outcome, 'general');
});

test('a finding carries the ids of its duties, because Article 50 asks for a mark in one case and for a notice in another', async () => {
  const body = 'We are building an AI that generates photos of people wearing our winter coats.';
  const classify = async () => ({ status: 'classified', system: { role: 'provider' }, duty_count: 2, duty_ids: ['ai_literacy', 'synthetic_content_marking'],
    verdict: { label: 'TRANSPARENCY', triggers: [{ phrase: 'generates photos', provision: 'Article 50(2)' }] } });
  const found = await checkWorkItem({ summary: 'Coats', body, text: `Coats\n\n${body}` }, { classify, buildRequest });
  assert.deepEqual([found.label, found.dutyIds], ['TRANSPARENCY', ['ai_literacy', 'synthetic_content_marking']]);
});

test('no AI, no engine call: a text without AI or one that says so never leaves the site', async () => {
  const classify = () => assert.fail('the engine was asked');
  assert.equal((await checkWorkItem({ summary: 'New monitor', body: '', text: 'New monitor' }, { classify, buildRequest })).outcome, 'unrelated');
  const sorted = 'A tool sorts CVs by date. No AI is used to rank applicants.';
  assert.equal((await checkWorkItem({ summary: 'CVs', body: sorted, text: `CVs\n\n${sorted}` }, { classify, buildRequest })).outcome, 'no-ai');
});

test('a ticket about code that a panel turns away is no finding either', async () => {
  const classify = () => assert.fail('the engine was asked');
  const body = 'Seen in production since May. Two customers wrote to us. The chatbot waits for the same lock, see OrderDao.java.';
  assert.equal((await checkWorkItem({ summary: 'Order export is slow', body, text: `Order export is slow\n\n${body}` }, { classify, buildRequest })).outcome, 'unrelated');
});

test('a prohibited verdict is never dropped because the engine names no words for its article', async () => {
  const body = 'Download photos from Instagram to build a face recognition database.';
  const classify = async () => ({ status: 'classified', system: { role: 'provider' }, duty_count: 1,
    verdict: { label: 'PROHIBITED', plain_label: 'Potentially prohibited practice', triggers: [{ phrase: 'face recognition', provision: 'Annex III point 1(a)' }] } });
  const found = await checkWorkItem({ summary: 'Faces', body, text: `Faces\n\n${body}` }, { classify, buildRequest });
  assert.deepEqual([found.outcome, found.label, found.quote.provision, found.quote.phrase], ['finding', 'PROHIBITED', 'Article 5', 'face recognition']);
});

test('a word that means something else in most backlogs is no finding: release candidates, our team, a cloud migration', async () => {
  const check = (summary, phrase, provision, label = 'HIGH-RISK') => checkWorkItem({ summary, body: '', text: summary }, { buildRequest,
    classify: async () => ({ status: 'classified', system: { role: 'provider' }, duty_count: 20, verdict: { label, plain_label: label, triggers: phrase ? [{ phrase, provision }] : [] } }) });
  for (const [summary, phrase, provision] of [
    ['AI picks the release candidate with the fewest open bugs', 'candidate', 'Annex III point 4(a)'],
    ['AI assistant that generates weekly status reports for our team', 'our team', 'Annex III point 4(b)'],
    ['AI estimates the risk of a cloud migration', 'risk', 'Annex III point 7(b)'],
    ['AI finds the termination clauses in the contracts of our team', 'our team', 'Annex III point 4(b)'],
  ]) assert.equal((await check(summary, phrase, provision)).outcome, 'general', summary);
  for (const [summary, phrase, provision] of [
    ['AI ranks every candidate who applied for the job', 'candidate', 'Annex III point 4(a)'],
    ['AI rates how our team performs', 'our team', 'Annex III point 4(b)'],
    ['AI proposes which contracts of our team to terminate', 'our team', 'Annex III point 4(b)'],
    ['AI estimates the risk of irregular migration at the border', 'risk', 'Annex III point 7(b)'],
    ['AI scores who gets a loan', 'loan', 'Annex III point 5(b)'],
  ]) assert.deepEqual([(await check(summary, phrase, provision)).outcome, (await check(summary, phrase, provision)).quote.phrase], ['finding', phrase], summary);
  // Neither words nor a provision: nothing to show a colleague. A ban is never dropped.
  assert.equal((await check('AI adds watermarks to our product images', '', '', 'TRANSPARENCY')).outcome, 'general');
  const ban = await check('AI reads the room', '', '', 'PROHIBITED');
  assert.deepEqual([ban.outcome, ban.quote.provision, ban.quote.before], ['finding', 'Article 5', 'AI reads the room']);
});

test('an open question about a listed use is listed with the likely answers and the sentence behind it', async () => {
  const body = 'We build a model that predicts which students will fail.';
  const question = { id: 'annex_iii_area', question: 'Which Annex III activity does the system support?', options: [
    { value: '3(b)', label: 'Evaluating learning outcomes', facts: { annex_iii_points: ['3(b)'] } }, { value: '6(a)', label: 'Victims', facts: { annex_iii_points: ['6(a)'] } },
    { value: 'none', label: 'None of these', facts: { annex_iii_points: [] } }] };
  const uses = [{ point_code: '3(b)', confidence: 0.8 }, { point_code: '6(a)', confidence: 0.1 }];
  const check = (candidates) => checkWorkItem({ summary: 'Course', body, text: `Course\n\n${body}` },
    { classify: async () => ({ status: 'needs_input', system: {}, question, candidate_uses: candidates }), buildRequest });
  const asked = await check(uses);
  assert.deepEqual([asked.outcome, asked.quote.before, asked.quote.provision], ['question', body, 'Annex III point 3(b)']);
  assert.deepEqual(asked.answers.map(({ answer }) => answer), ['Evaluating learning outcomes', 'None of these']);
  assert.equal((await check([uses[1]])).outcome, 'general');
  assert.equal((await check([{ point_code: '8(a)', confidence: 0.8 }])).outcome, 'general', 'nothing in the text is about a court');
});

test('a listed or banned use the engine knows by its meaning is not lost, unless the text is about something else', async () => {
  const roles = [{ label: 'We build it', facts: { role: 'provider' } }, { label: 'Someone else does', facts: { role: 'deployer' } }];
  const answer = (role, label) => ({ status: 'classified', system: { role }, duty_count: 9, verdict: { label, plain_label: label, triggers: [] } });
  const ask = (question, fact, uses = []) => ({ status: 'needs_input', question, system: { role: null, understood: [{ fact, phrase: 'Similar to: words of another text' }] }, candidate_uses: uses });
  const check = (summary, classify) => checkWorkItem({ summary, body: '', text: summary }, { buildRequest, classify });

  const ban = await check('AI that notices when viewers get upset and pushes a coupon',
    async ({ role }) => (role ? answer(role, 'PROHIBITED') : ask({ id: 'role', options: roles }, 'Article 5: exploits a weakness')));
  assert.deepEqual([ban.outcome, ban.label, ban.titleOnly], ['finding', 'PROHIBITED', true]);

  // Without words it could quote, the engine asks who builds the system and then which listed use it is.
  const use = async (summary, code) => {
    const uses = [{ point_code: code, confidence: 0.8 }];
    const area = { id: 'annex_iii_area', options: [{ value: code, label: code, facts: { annex_iii_points: [code] } }, { value: 'none', label: 'None', facts: { annex_iii_points: [] } }] };
    return (await check(summary, async ({ role, annex_iii_points: points }) => (!role ? ask({ id: 'role', options: roles }, `Annex III ${code}`, uses)
      : !points ? ask(area, `Annex III ${code}`, uses) : answer(role, points.length ? 'HIGH-RISK' : 'MINIMAL')))).outcome;
  };
  for (const [code, listed, ordinary] of [
    ['1(a)', 'AI that finds a person again in our camera footage', 'AI that finds duplicate customers in the CRM'],
    ['2', 'AI that steers the pumps of the drinking water network', 'AI that restarts our servers when they fail'],
    ['3(b)', 'AI that marks the essays of first-year students', 'Book the exam slots for the AI certification of the platform team'],
    ['4(b)', 'Camera AI that checks how fast warehouse staff pick orders', 'AI agent performance is slow, monitor the latency'],
    ['5(a)', 'AI that decides who can claim a housing allowance', 'AI that decides which feature requests we accept'],
    ['5(b)', 'AI that decides who can pay later', 'The credits for our AI service run out on Friday'],
    ['5(c)', 'AI that sets what people pay for life insurance', 'Add the new AI servers to our insurance'],
    ['5(d)', 'AI that sorts 112 calls by urgency', 'Use AI to triage support tickets by urgency'],
    ['6(a)', 'AI that tells the police who may become a victim', 'AI that tells us which services may fail next'],
    ['7(b)', 'AI that rates the risk of people who ask for a visa', 'AI that rates the risk of every release'],
    ['8(a)', 'AI that proposes a ruling to the judge', 'Legal risk plan for our AI infrastructure'],
    ['8(b)', 'AI that tells voters whom to vote for', 'AI that tells users which plan to choose'],
  ]) {
    assert.equal(await use(listed, code), 'question', listed);
    assert.equal(await use(ordinary, code), 'general', ordinary);
  }
});

test('a general-purpose model of one\'s own and an AI that answers questions are found by their meaning too', async () => {
  const roles = { id: 'role', options: [{ label: 'We build it', facts: { role: 'provider' } }, { label: 'Someone else does', facts: { role: 'deployer' } },
    { label: 'We provide the general-purpose AI model itself', facts: { role: 'provider', provides_gpai_model: true } }] };
  const read = (role, fact) => ({ role, understood: [{ fact, phrase: 'Similar to: words of another text' }] });
  const engine = (fact, label, { knowsRole = false, use = label } = {}) => async ({ role = knowsRole ? 'provider' : undefined }) => (!role ? { status: 'needs_input', question: roles, system: read(null, fact) }
    : { status: 'classified', system: read(role, fact), duty_count: 2, verdict: { label: role === 'deployer' ? use : label, plain_label: label, triggers: [] } });
  const check = (summary, body, classify) => checkWorkItem({ summary, body, text: [summary, body].filter(Boolean).join('\n\n') }, { buildRequest, classify });

  // The sample of "Start here": the engine knows it by its meaning and names no words.
  const model = await check('General-purpose AI model provider', 'We train and place our own general-purpose AI model on the EU market for others to integrate.', engine('provides gpai model', 'GPAI', { knowsRole: true }));
  assert.deepEqual([model.outcome, model.label, model.quote.provision], ['finding', 'GPAI', 'Article 53 (general-purpose AI model)']);
  assert.equal(words(model.quote), 'We train and place our own general-purpose AI model on the EU market for others to integrate.[]');
  // Without "we", only the role is open, and the short answers of the list settle it.
  const open = await check('Release our own open-weight AI model', '', engine('provides gpai model', 'GPAI'));
  assert.deepEqual([open.outcome, open.label, open.answers.map(({ facts }) => facts.role)], ['finding', 'GPAI', ['provider', 'deployer']]);

  // Whoever only uses such a model is no provider of one, whatever the engine finds similar.
  for (const text of ['Use an LLM as a judge in our evaluation pipeline', 'Python worker crashes during LLM batch inference', 'LLM that ranks search results in our help center', 'Rovo should not use LLM training data for these prompts',
    'Evaluate foundation models for our search', 'Copilot licence renewal for 40 developers'])
    assert.equal((await check(text, '', engine('provides gpai model', 'GPAI'))).outcome, 'general', text);

  const answers = engine('direct human interaction', 'TRANSPARENCY', { use: 'MINIMAL' });
  for (const text of ['AI answers questions about our products on the website', 'AI agent for IT support that answers password questions from employees', 'Questions of customers are answered by an AI at night']) {
    const found = await check(text, '', answers);
    assert.deepEqual([found.outcome, found.label, found.quote.provision], ['finding', 'TRANSPARENCY', 'Article 50(1)'], text);
  }
  // The engine gives the same reading to these, but no person talks to that AI.
  for (const text of ['Database migration assistant with AI', 'AI suggests replies to customer emails, an agent sends them', 'AI turns live chat transcripts into help articles', 'Answer the open questions about our AI budget'])
    assert.equal((await check(text, '', answers)).outcome, 'general', text);
});

test('a failed check is an error of this work item, never a quiet "nothing found"', async () => {
  await assert.rejects(checkWorkItem(item('HR-209'), { classify: async () => { throw new Error('service down'); }, buildRequest }), /service down/);
});

test('quotes are the sentence itself, cut between words, also when the space after a full stop is missing', () => {
  const text = 'First one. We need help flows.This tool ranks people every day! Last one';
  assert.equal(words(quoteAround(text, 'ranks')), 'This tool [ranks] people every day!');
  const long = `${'word '.repeat(60)}ranks applicants ${'more '.repeat(60)}`.trim();
  const cut = quoteAround(long, 'RANKS', 100);
  assert.equal(cut.phrase, 'ranks');
  assert.match(cut.before, /^… word/);
  assert.match(cut.after, /more …$/);
  assert.ok(words(cut).length <= 110, String(words(cut).length));
  assert.equal(quoteAround(text, 'missing'), null);
  assert.equal(quoteAround(text, ''), null);
});
