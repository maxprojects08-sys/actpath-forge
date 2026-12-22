// The backlog X-ray's search: what Jira is asked for, what counts as a candidate, and what is left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiSignal, candidateJql } from '../src/xray/terms.js';
import { cleanKeys, countWorkItems, findCandidates, LONG_RUN, OWN_LABELS, readWorkItems, RUN_SIZE } from '../src/xray/search.js';
import { nextRunSize } from '../src/frontend/features/xrayModel.js';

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
  for (const term of ['"AI"', '"\\"facial recognition\\""', '"\\"künstliche Intelligenz\\""', '"\\"intelligence artificielle\\""', '"\\"inteligencia artificial\\""']) assert.ok(jql.includes(`summary ~ ${term} OR description ~ ${term}`), term);
  assert.match(jql, /ORDER BY updated DESC$/);
});

test('the search names the two fields it reads, in flat lists, so Jira does not leave work items out without an error', () => {
  // Counted on Atlassian's sample data on 22/12/2026, 8 to 12 times each. "text ~" asks every text field of the site: up to 76
  // conditions Jira found everything each time, from 78 on it often lost most of it. By name 1,650 conditions lost nothing,
  // but with brackets round each word 450 did.
  const jql = candidateJql(OWN_LABELS);
  assert.doesNotMatch(jql, /text ~/);
  // Only the pair of "clone" and "voice" has one word on each side.
  assert.equal(jql.match(/\(summary ~ ("(?:[^"\\]|\\.)*") OR description ~ \1\)/g).length, 2);
  assert.ok(jql.match(/ ~ /g).length <= 700);
});

test('a text counts when it names AI or describes a regulated use, and the X-ray knows which of the two', () => {
  const says = (text) => aiSignal(text)?.saysAi ?? null;
  for (const text of ['Use AI to route tickets', 'We use ai tools for this', 'Train a machine-learning model', 'WhatsApp bot for the papers people have to bring', 'Phone bot for appointments', 'Wir nutzen eine KI, die Bewerber sortiert und bewertet.',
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

// How Jira answers the search, as far as these tests need it: a single word is found in any of its forms, a phrase as it is.
const stem = (word) => word.toLowerCase().replace(/(?:ations?|ings?|ed|es|s|e|y)$/, '');
const finds = (text) => {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const has = (term) => (term.startsWith('"') ? ` ${words.join(' ')} `.includes(` ${term.toLowerCase().match(/[\p{L}\p{N}]+/gu).join(' ')} `) : words.map(stem).includes(stem(term)));
  const asked = candidateJql().replace(/ ORDER BY.*$/, '').replace(/summary ~ ("(?:[^"\\]|\\.)*") OR description ~ \1/g, (_, term) => `has(${term})`).replace(/ AND /g, ' && ').replace(/ OR /g, ' || ');
  return new Function('has', `return ${asked}`)(has);
};

test('uses that people describe by what they do are found and read, though nobody wrote "AI"', () => {
  for (const text of [
    'Webcam tool that tells the teacher which students are bored or frustrated during online class', 'Burnout detector that watches staff through the webcam',
    'Staff mood monitor: reads how people feel from their messages', 'Detect if a candidate is nervous from their voice', 'Score call centre agents on their tone of voice',
    'City app gives every resident a trust score from their behaviour', 'Scrape faces from Instagram to train our face search',
    'Predict who will commit a crime based on their personality and social media profile', 'App that undresses women in photos, upload any picture',
    'Rank applicants for open roles from their CVs', 'We use HireVue to score video interviews', 'Predict which employees are about to quit, list goes to HR every month',
    'Track keystrokes and give each remote worker a productivity score', 'Score rental applicants on how likely they are to pay the rent',
    'Predict which students will drop out and steer them into easier courses', 'ER triage: sort incoming patients by urgency',
    'Stadium: match faces of everyone entering against the list of banned fans, deny entry if match.', 'Detect lung cancer on CT scans and show the radiologist where to look',
    'Detectar las emociones de los alumnos en clase con la cámara', 'Bewerbungen automatisch vorsortieren und die besten 10 Kandidaten vorschlagen',
    'Add emotion analysis to video interviews', 'Camera that spots bored students in class', 'Find stressed employees from their Slack messages',
    'Detect angry callers from their voice', 'Measure how happy customers are from their faces', 'Detect emotions of drivers in the car and play calming music',
    'Recognise people on the office cameras', 'The cameras at the entrance recognise known shoplifters from our watchlist', "Reconeixement facial a l'entrada de la discoteca",
    'Tell if someone is gay from their photo', 'Sort users by ethnicity from their profile pictures', 'Guess ethnicity and religion of users from their profile photos',
    'Weekly work score for each engineer from Jira activity', 'Assign picking tasks to workers based on their speed and error rate last week', 'Spot cheating in the exam room with cameras',
    'Sort 112 calls by how urgent they are', 'Health insurance price based on smartwatch data', 'Send gambling offers to players right after they lose',
    'Model suggests who should be promoted and who goes on a performance plan', 'Insulin pump: algorithm sets the dose automatically',
    'Agent that decides who gets a loan', 'We build a model that decides if a freelancer gets a loan based on their bank transactions.', 'Bot that interviews job candidates',
    'Agent that screens job applicants', "Clone the CEO's voice for our training videos", 'A bot that finds the best candidates on LinkedIn for our open position.',
    'Predict crime: police software that says who will commit a burglary, based on where they live', 'Predict which residents are likely to become criminals from their social media posts.',
  ]) {
    assert.ok(finds(text), `Jira is not asked for: ${text}`);
    assert.deepEqual(aiSignal(text), { saysAi: false }, text);
  }
});

test('ordinary work with the same words is no candidate', () => {
  for (const text of [
    'Sort the employees table by last name', 'Match the driver version to the JDBC release', 'Flag deprecated candidate builds in the pipeline',
    'Order webcams for the meeting rooms', 'Interview candidates for the design role and rank your top three by hand', 'Approve the loan application of the Berlin office',
    'Automatically log staff out after 30 minutes', 'Score of the exam does not show for students on Safari', 'Update the insurance model T&Cs on the website',
    "J'ai un problème avec mon écran, un employé doit venir", 'ho dato la carta ai candidati',
    'Social score cards for LinkedIn posts', 'Customers are unhappy with the new chat window', 'Recognize staff achievements in the newsletter', 'Identify the owner of the old servers',
    'Emergency calls dashboard: show open calls', 'Health insurance form: date of birth picker broken on Safari', 'Block gambling sites on the guest wifi', 'Students cheat sheet for the library',
    'The data model sets the default values', 'Religion field in the payroll form', 'Assign the tasks of the sales team to the new employee', 'Post the photo of the race on the intranet',
    'new disk in srv-14 is GPT, old BIOS only boots MBR',
    'The app decides if the credit card form is shown', 'Service decides who gets the credit note by email', 'The app decides which loan form to show', 'Decide who gets a loan laptop', 'The agent that took the call was rude to the applicant', 'Interview the candidates for the bot team',
    'The bot picks the best candidate build for the nightly run', 'Search tool finds duplicate candidate keys in the table',
    'Clone the Voice of the Customer survey from last year', 'Clone the repository of the voice team',
  ]) assert.equal(aiSignal(text), null, text);
});

test('products and models that are AI count as AI, people and places with the same name do not', () => {
  for (const text of ['Rovo agent that screens job applicants', 'Let Rovo answer HR questions', 'Use Copilot to write unit tests', 'Use Claude to rank the CVs of job applicants',
    'Claude agent reads LinkedIn profiles and writes to the best candidates', 'Gemini summarises the calls of our customers', 'Fine-tune Llama for our customer support bot', 'Host Mistral 7B in our own cluster',
    'Our startup trains a large multimodal foundation model and sells access to it through an API.']) {
    assert.ok(finds(text), `Jira is not asked for: ${text}`);
    assert.deepEqual(aiSignal(text), { saysAi: true }, text);
  }
  for (const text of ['Claude will review the contract on Monday', 'Send the CVs of the applicants to Claude', 'Book the Gemini room for Friday', 'Visit the llama farm with the team', 'Mistral wind warning for the regatta',
    'Download the tokenizer from Hugging Face in the build'])
    assert.equal(aiSignal(text), null, text);
});

test('"ai" in lower case counts when its neighbour shows that it is a thing somebody buys, builds or uses', () => {
  for (const text of ['we use a third-party ai to rank job applicants', 'ai that ranks job applicants', 'ai to sort the cvs', 'our vendor ai reads the cvs']) assert.deepEqual(aiSignal(text), { saysAi: true }, text);
  for (const text of ["j'ai que deux écrans", 'consegnare i documenti ai clienti che aspettano', 'ho scritto ai candidati']) assert.equal(aiSignal(text), null, text);
});

test('KI and IA are AI in a short title of another language, not in English', () => {
  for (const text of ['KI entscheidet, wer Bürgergeld bekommt', 'KI erkennt Hautkrebs auf Handyfotos', 'Quiero que la IA filtre los currículums y descarte a los que no encajan', "L'IA tria les CV", 'IA para corregir exámenes'])
    assert.deepEqual(aiSignal(text), { saysAi: true }, text);
  for (const text of ['IA review for the help centre', 'New IA of the docs site', 'KI-204 shows up in the release notes']) assert.equal(aiSignal(text), null, text);
});

test('names of machine learning count as AI', () => {
  for (const text of ['ML model adjusts the traffic lights in real time', 'Approve or decline personal loan applications with a gradient boosting model', 'Train a random forest on the churn data']) {
    assert.ok(finds(text), `Jira is not asked for: ${text}`);
    assert.deepEqual(aiSignal(text), { saysAi: true }, text);
  }
  assert.equal(aiSignal('Order 250 ml model bottles for the booth'), null);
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

test('a short last page is read along, so one run can finish a small backlog', async () => {
  const page = (from, count) => Array.from({ length: count }, (_, i) => issue(`D-${from + i}`, i < 62 ? 'AI chatbot' : 'Upgrade the CRM'));
  const { request, asked } = jira([{ issues: page(1, 100), nextPageToken: 'two' }, { issues: page(101, 14) }], 114);
  const found = await findCandidates({ request });
  assert.deepEqual([asked.length, found.candidates.length, found.read, found.nextPageToken], [2, 76, 114, null]);
  // The screen takes that many in one go when nothing is left, and not one more.
  assert.deepEqual([nextRunSize(LONG_RUN), nextRunSize(LONG_RUN + 1)], [LONG_RUN, RUN_SIZE]);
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
