// Every design change of "Find a version you can ship", against the real engine: a text a team would write really gets
// the provision, and the changed design really gets a better verdict. Run with a local engine:
//   ACTPATH_LIVE_URL=http://127.0.0.1:8765 node --test --experimental-test-module-mocks test/ship-version-library.live.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';
import { verdictLine } from '../src/frontend/features/lines.js';
import { versionCommentAdf } from '../src/shipversion/comment.js';
import { REDESIGNS } from '../src/shipversion/redesigns.js';
import { planChanges } from '../src/shipversion/plan.js';
import { findVersions, wordingFor } from '../src/shipversion/search.js';

const url = process.env.ACTPATH_LIVE_URL;
const live = url ? test : test.skip;

const answers = new Map();
/** The engine is deterministic, so the same request is asked once. */
const run = (request) => {
  const key = JSON.stringify(request);
  if (!answers.has(key)) {
    answers.set(key, fetch(`${url}/api/forge/classify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: key })
      .then(async (response) => { const body = await response.json(); assert.ok(response.ok, `${response.status} for ${key}: ${JSON.stringify(body).slice(0, 200)}`); return body; }));
  }
  return answers.get(key);
};
const each = async (items, work, limit = 8) => {
  const queue = [...items];
  await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) await work(queue.shift()); }));
};

// What a team would write, by the provision it falls under. Several where a change is only for one kind of place.
const TYPICAL = {
  'Article 5(1)(a)': ['We buy an AI tool that plays subliminal messages in our shop app so that customers buy more without noticing.'],
  'Article 5(1)(b)': ['We buy an AI tool that finds low-income people in debt and pushes high-interest payday loans to them.', 'We buy an AI tool that finds gamblers with an addiction and lures them back to our casino with offers.'],
  'Article 5(1)(c)': ['We buy an AI tool that gives every citizen a social score from their behaviour online and refuses housing to people with a low score.', 'We buy an AI tool that gives every customer a social score from their behaviour online and refuses service to people with a low score.'],
  'Article 5(1)(d)': ['Our police department buys an AI tool that predicts who will commit a crime from personality traits alone.'],
  'Article 5(1)(e)': ['We buy an AI tool that scrapes faces from social media to build a facial recognition database.'],
  'Article 5(1)(f)': ['We buy a tool that watches employees through their webcam in calls and scores how engaged, bored or stressed they look, so managers can see who is motivated.',
    'We buy a tool that detects from the camera whether students are bored or anxious during lessons.',
    'We buy a camera that detects the emotions of our lorry drivers at work and tells the manager who is stressed.'],
  'Article 5(1)(g)': ['We buy an AI tool that infers the religion and political opinions of visitors from their faces.'],
  'Article 5(1)(h)': ['Our police department buys real-time facial recognition for public squares to find suspects in the crowd.'],
  'Annex III point 1(a)': ['We buy facial recognition cameras that identify people in our shopping centre from a distance.',
    'We buy facial recognition cameras for our shops that identify known shoplifters from a distance.',
    'We buy facial recognition cameras for the office entrance that identify people from a distance.'],
  'Annex III point 1(b)': ['We buy a biometric categorisation tool that groups visitors by health condition from the way they walk.'],
  'Annex III point 1(c)': ['We buy an AI tool that detects the emotions of customers from their voice during support calls.', 'We buy an AI tool that detects the emotions of car drivers on the road and shows an alert.'],
  'Annex III point 2': ['We buy an AI tool that controls the pressure valves of the city water supply as a safety component.', 'We use an AI that controls traffic lights to prevent accidents on the city road network.'],
  'Annex III point 3(a)': ['Our university buys an AI tool that decides which applicants are admitted to each degree.'],
  'Annex III point 3(b)': ['Our school buys an AI tool that grades student essays and exams.'],
  'Annex III point 3(c)': ['Our school buys an AI tool that decides which level of education each student should be placed in.'],
  'Annex III point 3(d)': ['Our university buys an AI tool that watches students during online exams and flags cheating.'],
  'Annex III point 4(a)': ['We buy a tool from a vendor that reads CVs and ranks job applicants so recruiters see the best candidates first.'],
  'Annex III point 4(b)': ['We buy an AI tool that monitors how employees perform and suggests who should be promoted or dismissed.',
    'We buy an AI tool that monitors the behaviour of our couriers and evaluates how well each employee performs.'],
  'Annex III point 5(a)': ['Our city council buys an AI tool that decides who is eligible for housing benefits.'],
  'Annex III point 5(b)': ['We buy an AI tool that scores the creditworthiness of people who apply for a loan.'],
  'Annex III point 5(c)': ['We buy an AI tool that sets the price of life insurance for each person from their health data.'],
  'Annex III point 5(d)': ['We buy an AI tool that classifies emergency calls and decides which ambulance goes first.',
    'Our hospital buys an AI tool for emergency patient triage that decides who is seen first.'],
  'Annex III point 6(a)': ['Our police department buys an AI tool that assesses the risk of a person becoming a victim of domestic violence.'],
  'Annex III point 6(b)': ['Our police department buys an AI lie detector for interviews with suspects.'],
  'Annex III point 6(c)': ['Our police department buys an AI tool that evaluates how reliable the evidence in a criminal case is.'],
  'Annex III point 6(d)': ['Our police department buys an AI tool that assesses the risk that a person will reoffend from their criminal record.'],
  'Annex III point 6(e)': ['Our police department buys an AI tool that builds profiles of suspects during criminal investigations.'],
  'Annex III point 7(a)': ['Our border agency buys an AI lie detector for interviews with travellers.'],
  'Annex III point 7(b)': ['Our border agency buys an AI tool that assesses the security risk of each person who wants to enter the country.'],
  'Annex III point 7(c)': ['Our immigration office buys an AI tool that examines asylum applications and recommends a decision.'],
  'Annex III point 7(d)': ['Our border agency buys an AI tool for border biometric identification of people arriving without papers.'],
  'Annex III point 8(a)': ['Our court buys an AI tool that researches the law and suggests how to apply it to each case.'],
  'Annex III point 8(b)': ['Our party buys an AI tool that sends voters personal messages to influence how they vote in the election.'],
};
const fits = (entry, text) => !(entry.when && !entry.when.test(text)) && !(entry.unless && entry.unless.test(text));

live('the engine really finds the provision in every typical text', async () => {
  const wrong = [];
  await each(Object.entries(TYPICAL).flatMap(([provision, texts]) => texts.map((text) => ({ provision, text }))), async ({ provision, text }) => {
    const result = await run({ description: text, role: 'deployer' });
    if (!result.verdict?.triggers?.some((one) => one.provision === provision)) wrong.push(`${provision}: ${result.verdict?.label} ${JSON.stringify(result.verdict?.triggers?.map((one) => one.provision))} for "${text}"`);
  });
  assert.deepEqual(wrong, []);
});

live('every design change is offered for each provision it answers, with a verdict that really got better', { timeout: 240000 }, async () => {
  const wrong = [];
  await each(REDESIGNS.flatMap((entry) => entry.answers.map((provision) => ({ entry, provision }))), async ({ entry, provision }) => {
    const text = (TYPICAL[provision] ?? []).find((one) => fits(entry, one));
    if (!text) { wrong.push(`${entry.id}: no typical text for ${provision}`); return; }
    const request = { description: text, role: 'deployer' };
    const result = await run(request);
    if (!planChanges(result, text).redesigns.some(({ id }) => id === entry.id)) { wrong.push(`${entry.id}: not tried for ${provision}`); return; }
    const found = await findVersions({ description: text, result, request, only: entry.id, run });
    const version = found.versions.find(({ id }) => id === entry.id);
    if (!version) wrong.push(`${entry.id}: no better for ${provision} (${result.verdict.label})`);
    else if (verdictLine(version.result).rank < 2) wrong.push(`${entry.id}: only ${version.result.verdict.label} for ${provision}`);
    else if (entry.task && version.result.verdict.label !== 'NOT HIGH-RISK') wrong.push(`${entry.id}: the exception gives ${version.result.verdict.label}`);
  });
  assert.deepEqual(wrong, []);
});

live('the new wording stands on its own, for whoever builds the system and for whoever buys it', { timeout: 240000 }, async () => {
  const wrong = [];
  await each(REDESIGNS.flatMap((entry) => ['deployer', 'provider'].map((role) => ({ entry, role }))), async ({ entry, role }) => {
    const result = await run({ description: `${entry.name}\n\n${wordingFor(entry, role)}`, role });
    const rank = verdictLine(result)?.rank ?? -1;
    // An Article 6(3) version may still be read as the listed use it comes from, but as no other one.
    const other = (result.system?.annex_iii_points ?? []).filter(({ point_code: code }) => !(entry.task && entry.answers.includes(`Annex III point ${code}`)));
    if (entry.task ? other.length : rank < 2) wrong.push(`${entry.id} as ${role}: ${result.status} ${result.verdict?.label ?? result.question?.id} ${JSON.stringify(result.system?.understood?.map(({ fact, phrase }) => `${fact}=${phrase}`))}`);
  });
  assert.deepEqual(wrong, []);
});

live('none of the changes people believe in helps, whatever provision applies', { timeout: 240000 }, async () => {
  const wrong = [];
  await each(Object.values(TYPICAL).flat(), async (text) => {
    const request = { description: text, role: 'deployer' };
    const result = await run(request);
    for (const { id, adds, answers } of planChanges(result, text).beliefs) {
      const after = await run({ ...request, description: `${text} ${adds}`, ...(answers ? { answers } : {}) });
      if (after.verdict?.label !== result.verdict.label || after.duty_count < result.duty_count) wrong.push(`${id}: ${result.verdict.label} ${result.duty_count} became ${after.verdict?.label} ${after.duty_count} for "${text}"`);
    }
  });
  assert.deepEqual(wrong, []);
});

const samples = {
  webcam: { title: 'Webcam engagement analytics', body: 'We buy a tool that watches employees through their webcam in calls and scores how engaged, bored or stressed they look, so managers can see who is motivated.', role: 'deployer' },
  hiring: { title: 'Hiring assistant', body: 'We build an AI that ranks job applicants for our HR team, so recruiters see the strongest CVs first. HR makes the final decision on every candidate.' },
};
const search = async ({ title, body, role }) => {
  const request = { description: `${title}\n\n${body}`, ...(role ? { role } : {}) };
  const result = await run(request);
  const started = Date.now();
  let calls = 0;
  const found = await findVersions({ title, description: request.description, result, request, run: (one) => { calls += 1; return run(one); } });
  return { result, found, calls, ms: Date.now() - started };
};

live('the demo text: the meeting is measured, not the person, and the ban becomes minimal risk', async () => {
  const { result, found, calls, ms } = await search(samples.webcam);
  assert.equal(result.verdict.label, 'PROHIBITED');
  const [first] = found.versions;
  assert.equal(first.title, 'Measure the meeting, not the person');
  assert.equal(first.result.verdict.label, 'MINIMAL');
  assert.equal(first.duties.after, 1);
  assert.ok(found.noHelp.every((one) => one.result.verdict.label === 'PROHIBITED') && found.noHelp.some(({ id }) => id === 'person-in-the-loop'));
  assert.ok(calls <= 15, `${calls} checks`);
  assert.ok(ms < 20000, `${ms} ms`);
});

live('the CV ranking of a builder: a person in the loop does not help, other designs do', async () => {
  const { result, found, calls } = await search(samples.hiring);
  assert.equal(result.verdict.label, 'HIGH-RISK');
  const loop = found.noHelp.find(({ id }) => id === 'person-in-the-loop');
  assert.equal(loop.result.verdict.label, 'HIGH-RISK');
  assert.equal(loop.result.duty_count, result.duty_count);
  assert.ok(found.versions.length >= 4 && verdictLine(found.versions[0].result).rank === 3, JSON.stringify(found.versions.map(({ id }) => id)));
  assert.ok(calls <= 15, `${calls} checks`);
});

const real = [
  { title: 'Call quality scoring', role: 'deployer', gone: /rates each agent|low score|yearly review/i, stays: 'Calls are recorded in Amazon Connect and deleted after 30 days.',
    body: `As a team lead I want to know how my support agents perform.

We use a vendor's AI that listens to every support call and rates each agent on tone, empathy and politeness. Agents with a low score get coaching. The score feeds into the yearly review. Calls are recorded in Amazon Connect and deleted after 30 days.` },
  { title: 'Exam proctoring for the winter term', role: 'deployer', gone: /watches|flags|earlier exams|How the flags work/i, stays: 'Acceptance criteria\n- Works in Chrome and Firefox.',
    body: `Goal
Our university wants to run online exams from home.

Scope
- We buy a proctoring tool from a vendor.
- It watches students through their webcam during the exam.
- It flags suspicious eye movement and noise as possible cheating.

How the flags work
- The model learns from earlier exams.

Acceptance criteria
- Works in Chrome and Firefox.
- Data is stored in the EU.` },
];
live('in a long description the whole old design goes, also where the engine did not react to its words', async () => {
  for (const sample of real) {
    const { result, found, calls } = await search(sample);
    assert.equal(result.verdict.label, 'HIGH-RISK');
    const versions = found.versions.filter(({ kind }) => kind === 'redesign');
    assert.ok(versions.length >= 2, sample.title);
    for (const version of versions) assert.doesNotMatch(version.text, sample.gone, `${version.id}: ${version.text}`);
    assert.ok(versions[0].text.includes(sample.stays), versions[0].text);
    assert.ok(calls <= 15, `${calls} checks`);
  }
});

live('the comment about a version does not bring the old verdict back when linked work is read with the next check', async () => {
  const wrong = [];
  await each(Object.values(samples), async (sample) => {
    const { result, found } = await search(sample);
    await each(found.versions.filter((one) => one.kind === 'redesign' && !one.task), async (version) => {
      const words = [];
      const walk = (node) => { if (node.text) words.push(node.text); (node.content ?? []).forEach(walk); };
      walk(versionCommentAdf({ before: result, main: found.main, version, linked: { status: 'conflict' } }));
      const again = await run({ ...version.request, description: `${version.text}\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: ${words.join(' ').slice(0, 600)}` });
      if (verdictLine(again)?.rank !== verdictLine(version.result).rank) wrong.push(`${version.id}: ${again.status} ${again.verdict?.label} ${JSON.stringify(again.system?.understood?.map(({ fact, phrase }) => `${fact}=${phrase}`))}`);
    });
  });
  assert.deepEqual(wrong, []);
});
