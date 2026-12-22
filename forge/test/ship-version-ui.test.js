// The screen of "Find a version you can ship", rendered with the UI Kit double. The search is the real one on recorded
// engine answers; only the bridge to the resolvers is replaced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { findVersions } from '../src/shipversion/search.js';
import { importBundled } from './support/bundle.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.matchMedia = () => ({ matches: true });
const { ShipVersion } = await importBundled('src/frontend/features/ShipVersion.jsx');
const [webcam, cvRanking] = ['webcam', 'cv-ranking'].map((name) => JSON.parse(readFileSync(new URL(`./fixtures/ship-version-${name}.json`, import.meta.url), 'utf8')));
const answerFor = async (recorded, changes = {}) => {
  const found = await findVersions({ title: recorded.title, description: recorded.request.description, result: recorded.result, request: recorded.request,
    run: async (request) => recorded.answers.find((one) => JSON.stringify(one.request) === JSON.stringify(request)).result });
  return { ok: true, before: { ...recorded.result }, snapshot: 'token-2', ...found, versions: found.versions.map((one) => ({ ...one, seen: `seen-${one.id}` })), ...changes };
};
const FIND = 'Find a version you can ship';
const textOf = (node) => (node == null || typeof node === 'boolean' ? '' : typeof node === 'string' ? node : Array.isArray(node) ? node.map(textOf).join(' ') : textOf(node.children));

async function open({ recorded = webcam, invoke = async () => answerFor(recorded), kind = 'issue', result = recorded.result, evidence = { text: recorded.request.description } } = {}) {
  let r;
  const calls = [];
  const chosen = [];
  function Host() {
    const [version, setVersion] = React.useState(null);
    return React.createElement(ShipVersion, { kind, result, evidence, answers: { role: 'deployer' }, graphSnapshot: 'token-1', version,
      onVersion: (next) => { chosen.push(next); setVersion(next); }, invoke: (key, payload) => { calls.push({ key, payload }); return invoke(key, payload); } });
  }
  await act(async () => { r = TestRenderer.create(React.createElement(Host)); });
  const all = (type, label) => r.root.findAll((node) => node.type === type && (label === undefined || textOf(node.props.children) === label));
  const click = async (label, index = 0) => {
    const button = [...all('Button', label), ...all('LoadingButton', label), ...all('SectionMessageAction', label)][index];
    assert.ok(button, `no button "${label}"`);
    await act(async () => { button.props.onClick(); });
  };
  return { r, calls, chosen, all, click, text: () => textOf(r.toJSON()).replace(/\s+/g, ' ') };
}

test('one line and one button for a banned and for a high-risk design, nothing at all for a design that can ship', async () => {
  const banned = await open();
  assert.match(banned.text(), /This design should not ship as described\. ActPath can look for one that can\./);
  assert.equal(banned.all('Button').length, 1);
  assert.equal(banned.calls.length, 0);
  const high = await open({ recorded: cvRanking });
  assert.match(high.text(), /This design can ship once 8 duties are met\. ActPath can look for a lighter version\./);
  const minimal = { ...webcam.result, verdict: { label: 'MINIMAL', plain_label: 'Minimal' }, duty_count: 1 };
  for (const result of [minimal, { status: 'needs_input', question: {} }, null, { ...cvRanking.result, system: {}, verdict: { label: 'GPAI', triggers: [] } }]) assert.equal((await open({ result, evidence: undefined })).r.toJSON(), null);
  // Without the text the search still works: the server reads the work item itself.
  assert.equal((await open({ evidence: undefined })).all('Button', FIND).length, 1);
});

test('a banned design without another version is told so, instead of ending in silence', async () => {
  // Intimate images without consent: no redesign in the library answers this practice.
  const result = { ...webcam.result, verdict: { label: 'PROHIBITED', plain_label: 'Potentially prohibited practice', triggers: [], legal_basis: ['Article 5(1)(ba)'] }, system: { role: 'provider' } };
  const screen = await open({ result, evidence: { text: 'We build an app that removes the clothes from photos of women with AI.' } });
  assert.equal(screen.text().trim(), 'This design should not ship as described, and ActPath has no other version to suggest for this case. Take it to a legal review.');
  assert.equal(screen.all('Button').length, 0);
});

test('while it works the screen says how many changes are checked, then each version with both verdicts in words', async () => {
  let finish;
  const screen = await open({ invoke: () => new Promise((resolve) => { finish = resolve; }) });
  await screen.click(FIND);
  assert.match(screen.text(), /Checking 10 design changes against the AI Act/);
  assert.equal(screen.all('Button').length, 0, 'no second search while one is running');
  assert.deepEqual(screen.calls, [{ key: 'shipVersions', payload: { role: 'deployer', graphSnapshot: 'token-1' } }]);
  await act(async () => { finish(await answerFor(webcam)); });
  const text = screen.text();
  assert.match(text, /Tried 10 design changes\. 5 lead to a version you can ship\./);
  assert.match(text, /Measure the meeting, not the person Possibly prohibited Removed Webcam engagement analytics We buy a tool that watches employees .* Minimal risk 1 duty New Call length report We buy an AI tool that shows each team/);
  assert.match(text, /Ask people how it went Possibly prohibited becomes Minimal risk 1 duty/);
  assert.match(text, /Trade-off: No score per person/);
  assert.match(text, /What does not help Keep a person in the loop Still possibly prohibited/);
  assert.match(text, /A version is a proposal until the description itself is changed and checked again\. Legal information, not legal advice\./);
  assert.ok(screen.all('Link').every((link) => /^https:\/\/(?:eur-lex|digital-strategy\.ec)\.europa\.eu\//.test(link.props.href)));
  // The words that go are struck through, not only red.
  assert.ok(screen.r.root.findAll((node) => node.type === 'Text' && node.props.as === 'strike').length >= 2);
  assert.equal(screen.all('Heading').filter((node) => node.props.as === 'h4').length, 4);
  await screen.click('Show 2 more versions');
  assert.match(screen.text(), /Measure the workload, not the worker/);
});

test('a chosen version goes to the map above, says so in words, and can be put back', async () => {
  const screen = await open();
  await screen.click(FIND);
  await screen.click('Choose this version', 1);
  assert.deepEqual(Object.keys(screen.chosen.at(-1)), ['id', 'title', 'result']);
  assert.equal(screen.chosen.at(-1).title, 'Ask people how it went');
  assert.equal(screen.chosen.at(-1).result.verdict.label, 'MINIMAL');
  assert.match(screen.text(), /Chosen\. The map above shows its route\./);
  await screen.click('Put this version back');
  assert.equal(screen.chosen.at(-1), null);
  assert.doesNotMatch(screen.text(), /Chosen\./);
});

test('a lighter version of a high-risk design: duties before and after, the exception and what it takes', async () => {
  const screen = await open({ recorded: cvRanking });
  await screen.click(FIND);
  assert.match(screen.text(), /Tried 9 design changes\. 4 lead to a lighter version\./);
  assert.match(screen.text(), /High-risk 8 duties Removed .* Minimal risk 1 duty New/);
  assert.match(screen.text(), /1 duty is left Help your staff understand the AI they use · Article 4\(1\) 7 duties go Use the system as its instructions say · Article 26\(1\)/);
  await screen.click('Show the new wording', 1);
  assert.match(screen.text(), /Only the provider can use this exception\. Ask your vendor for its written assessment \(Article 6\(4\)\) and its registration \(Article 49\(2\)\)\. Without them, treat it as high-risk\./);
  assert.match(screen.text(), /Build it yourself instead of buying it Still high-risk, 20 duties/);
  await screen.click('Show why');
  assert.match(screen.text(), /a system that profiles people always stays high-risk \(Article 6\(3\)\)/);
  assert.match(screen.text(), /“Testing in real world conditions shall not be covered by that exclusion\.” Article 2\(8\)/);
});

test('adding: one request for a double click, the comment to open, and no such button on a page', async () => {
  let finish;
  const screen = await open({ invoke: (key) => (key === 'shipVersions' ? answerFor(webcam) : new Promise((resolve) => { finish = resolve; })) });
  await screen.click(FIND);
  const add = screen.all('Button', 'Add this version to the work item')[0];
  await act(async () => { add.props.onClick(); add.props.onClick(); });
  assert.equal(screen.all('LoadingButton')[0].props.isLoading, true);
  const sent = screen.calls.filter(({ key }) => key === 'shipVersionSave');
  // Only the id, what was seen and the new snapshot are sent, never the wording or the verdict.
  assert.deepEqual(sent, [{ key: 'shipVersionSave', payload: { role: 'deployer', graphSnapshot: 'token-2', id: 'meeting-not-person', seen: 'seen-meeting-not-person' } }]);
  await act(async () => { finish({ ok: true, commentId: '555', issueKey: 'AI-7', already: false }); });
  assert.match(screen.text(), /Added to the work item It is a comment with the new wording, both verdicts and the articles/);
  assert.equal(screen.all('Link', 'Open the comment')[0].props.href, '/browse/AI-7?focusedCommentId=555');
  assert.equal(screen.all('LoadingButton').length, 0);
  const page = await open({ kind: 'page' });
  await page.click(FIND);
  assert.equal(page.all('LoadingButton').length, 0);
  assert.match(page.text(), /A version is a proposal until the page itself is changed/);
});

test('a refused comment and a failed search say what happened, and can be tried again', async () => {
  let allowed = false;
  const screen = await open({ invoke: async (key) => (key === 'shipVersions' ? answerFor(webcam) : allowed ? { ok: true, already: true } : { ok: false, code: 'forbidden', error: 'You do not have permission to comment on AI-7. Nothing was added.' }) });
  await screen.click(FIND);
  await screen.click('Add this version to the work item');
  assert.equal(screen.all('SectionMessage')[0].props.appearance, 'error');
  allowed = true;
  await screen.click('Add this version to the work item');
  assert.match(screen.text(), /Already added to the work item/);

  let works = false;
  const failing = await open({ invoke: async () => { if (works) return answerFor(webcam); throw new Error('Function timed out'); } });
  await failing.click(FIND);
  assert.match(failing.text(), /Try again/);
  assert.doesNotMatch(failing.text(), /Tried/);
  works = true;
  await failing.click('Try again');
  assert.match(failing.text(), /5 lead to a version you can ship/);
});

test('an answer that comes after the panel moved on changes nothing', async () => {
  let finish;
  const screen = await open({ invoke: () => new Promise((resolve) => { finish = resolve; }) });
  await screen.click(FIND);
  const errors = [];
  const original = console.error;
  console.error = (...args) => { errors.push(args); };
  await act(async () => { screen.r.unmount(); });
  await act(async () => { finish(await answerFor(webcam)); });
  console.error = original;
  assert.deepEqual(errors, []);
});

test('nothing found, words in linked work, a changed text and checks that failed are said in plain words', async () => {
  const none = await open({ invoke: async () => { const { versions, ...found } = await answerFor(webcam); return { ...found, status: 'nothing', versions: [], noBetter: versions }; } });
  await none.click(FIND);
  assert.match(none.text(), /Tried 10 design changes\. None leads to a version you can ship\. .*Take this design to a legal review/);
  const linked = await open({ invoke: async () => ({ ok: true, before: webcam.result, status: 'linked', source: { label: 'Parent epic', quote: 'bored or stressed' }, versions: [], noHelp: [] }) });
  await linked.click(FIND);
  assert.match(linked.text(), /The deciding words are not in this work item “bored or stressed” comes from linked work \(Parent epic\)\. ActPath does not rewrite somebody else’s text\./);
  const comment = await open({ invoke: async () => ({ ok: true, before: webcam.result, status: 'linked', source: { label: 'Comments', quote: 'bored' }, versions: [], noHelp: [] }) });
  await comment.click(FIND);
  assert.match(comment.text(), /“bored” stands in a comment on this work item, not in its text\. Change or delete that comment, then check again\./);
  const changed = await open({ invoke: async () => answerFor(webcam, { before: { ...cvRanking.result }, failed: 2, linked: { status: 'conflict', source: { label: 'Goals', quote: 'Know the mood' } } }) });
  await changed.click(FIND);
  assert.match(changed.text(), /The text or its linked work has changed since the check above\. These versions start from how it reads now: high-risk, 8 duties\./);
  assert.match(changed.text(), /2 more changes could not be checked this time\./);
  assert.match(changed.text(), /Linked work still describes the old design “Know the mood” \(Goals\) would bring the old verdict back/);
  await changed.click('Check again');
  assert.equal(changed.calls.length, 2);
  const now = await open({ invoke: async () => ({ ok: true, before: webcam.result, status: 'not_needed', tried: 0, versions: [], noHelp: [], failed: 0 }) });
  await now.click(FIND);
  assert.match(now.text(), /This work item reads differently now than in the check above\. Check it again first\./);
});
