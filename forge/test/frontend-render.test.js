// Renders the real panel code (bundled with esbuild, UI Kit swapped for host elements) against recorded API answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { openPanel, openTab, tabLabels } from './support/tabs.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const { PagePanel } = await importBundled('src/frontend/page-panel.jsx');

const textOf = (node) => {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  return textOf(node.children);
};

const badgeOf = (renderer) => renderer.root.findAll((n) => n.type === 'Heading' && n.props.testId === 'actpath-risk-badge');
const surfaceOf = (renderer) => renderer.root.findAll((n) => n.type === 'Box' && n.props.testId === 'actpath-verdict')[0].props.xcss;
const fact = (renderer, id) => textOf(renderer.root.findAll((n) => typeof n.type === 'string' && n.props.testId === `actpath-fact-${id}`)[0]?.children);
const choice = (renderer, label) => renderer.root.findAll((n) => n.type === 'Pressable' && textOf(n.children).trim().startsWith(label))[0];
const retryButtons = (renderer) => renderer.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Try again');

async function renderWith(answer) {
  const calls = [];
  globalThis.__invoke = async (key, payload) => {
    calls.push({ key, payload });
    if (key === 'warmUp') return { ok: true };
    if (key === 'pageState') return globalThis.__pageState ?? { ok: true, saved: null };
    if (key === 'savePage') return globalThis.__savePage(payload);
    if (key === 'createDossier') return globalThis.__createDossier(payload);
    return typeof answer === 'function' ? answer(payload, calls) : answer;
  };
  let renderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(PagePanel)); });
  return { renderer, calls, text: () => textOf(renderer.toJSON()) };
}

test('a high-risk page shows the badge, the next date, duties by date and EUR-Lex links', async () => {
  const result = fixture('classified-high-risk');
  const { renderer, calls, text } = await renderWith({ ok: true, pageId: '1', title: 'CV ranking design', result });
  assert.deepEqual(calls.map((c) => c.key).sort(), ['classifyPage', 'pageState', 'warmUp']);
  assert.deepEqual(calls.find((c) => c.key === 'classifyPage').payload, {});
  const badge = badgeOf(renderer);
  assert.equal(badge.length, 1);
  assert.equal(textOf(badge[0].children), 'High-risk');
  assert.equal(surfaceOf(renderer).backgroundColor, 'color.background.warning');
  const page = text();
  assert.match(page, /CV ranking design/);
  // The four key facts, each with its value and its note.
  assert.match(fact(renderer, 'role'), /Your role Deployer You use it/);
  assert.match(fact(renderer, 'duties'), /Duties 8 1 in force now/);
  assert.match(fact(renderer, 'date'), /Next date 2 Dec 2027 353 days left/);
  assert.match(fact(renderer, 'fine'), /Maximum fine €15 million for a breach, or 3% of turnover/);
  assert.match(page, /In force now/);
  assert.match(page, /From 2 Dec 2027/);
  assert.match(page, /Legal information, not legal advice/);
  assert.match(page, /not stored/);
  assert.ok(renderer.root.findAll((n) => n.type === 'Link').length >= result.duties.length, 'every duty links its article');
  // The phrases ActPath used are folded away until asked for.
  await openTab(renderer.root, 'Why');
  assert.doesNotMatch(text(), /from “job applicants”/);
  const links = renderer.root.findAll((n) => n.type === 'Link');
  const show = renderer.root.findAll((n) => n.type === 'Button' && /^Show the \d+ phrases/.test(textOf(n.children)))[0];
  await act(async () => { show.props.onClick(); });
  assert.match(text(), /from “job applicants”/);
  for (const link of links) {
    assert.equal(link.props.openNewTab, true);
    assert.match(link.props.href, /^https:\/\//);
  }
  // Every heading level is set explicitly, for screen-reader navigation.
  for (const h of renderer.root.findAll((n) => n.type === 'Heading')) assert.ok(h.props.as, 'heading without level');
});

test('a missing fact becomes a question; answering resends the facts and shows the verdict', async () => {
  const question = fixture('needs-input-role');
  const answered = fixture('classified-high-risk');
  const { renderer, calls, text } = await renderWith((payload) => ({ ok: true, title: 'CV ranking', result: payload.role ? answered : question }));
  assert.match(text(), /One question before the verdict/);
  const deployer = choice(renderer, 'We use an AI built by someone else');
  assert.ok(deployer, 'deployer option rendered as a choice');
  await act(async () => { await deployer.props.onClick(); });
  const last = calls.filter((c) => c.key === 'classifyPage').at(-1);
  assert.deepEqual(last.payload, { role: 'deployer' });
  assert.match(text(), /High-risk/);
  assert.match(text(), /You told us: Deployer \(you use it\)/);
  const change = renderer.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Change answers')[0];
  await act(async () => { await change.props.onClick(); });
  assert.deepEqual(calls.filter((c) => c.key === 'classifyPage').at(-1).payload, {});
  assert.match(text(), /One question before the verdict/);
});

test('an empty page shows guidance, not an error', async () => {
  const { renderer, text } = await renderWith({ ok: false, status: 'error', error: 'This page has no text to read.' });
  assert.equal(renderer.root.findAll((n) => typeof n.type === 'string' && n.props?.testId === 'actpath-empty').length, 1);
  assert.match(text(), /nothing to check yet/);
  assert.equal(renderer.root.findAll((n) => n.props?.testId === 'actpath-error').length, 0);
});

test('an API failure shows the message and a working retry', async () => {
  let attempt = 0;
  const { renderer, text } = await renderWith(() => (++attempt === 1
    ? { ok: false, status: 'error', error: 'The ActPath API did not answer in time. Try again in a moment.' }
    : { ok: true, result: fixture('classified-minimal') }));
  assert.match(text(), /did not answer in time/);
  const retry = retryButtons(renderer)[0];
  await act(async () => { await retry.props.onClick(); });
  assert.match(text(), /Minimal risk/);
});

test('a thrown invoke (Forge timeout) is caught and shown as a retryable error', async () => {
  const { text } = await renderWith(() => { throw new Error('Function timed out'); });
  assert.match(text(), /The check took too long/);
  assert.match(text(), /25 seconds/);
  assert.match(text(), /Try again/);
});

test('a missing backend (404) says the service is unavailable, not that Forge timed out, and offers a retry', async () => {
  const { text, renderer } = await renderWith({ ok: false, status: 'error', code: 'api_not_found', retryable: true, error: 'The ActPath service did not answer at its usual address (HTTP 404). It may be redeploying.' });
  assert.match(text(), /The ActPath service is unavailable/);
  assert.match(text(), /Try again in a few minutes/);
  assert.doesNotMatch(text(), /HTTP 404/);
  assert.doesNotMatch(text(), /timed out/);
  assert.equal(retryButtons(renderer).length, 1);
});

test('a refused request has no retry button, since retrying cannot help', async () => {
  const { text, renderer } = await renderWith({ ok: false, status: 'error', code: 'api_auth', retryable: false, error: 'The ActPath service refused this app\'s request (HTTP 401).' });
  assert.match(text(), /refused the request/);
  assert.equal(retryButtons(renderer).length, 0);
});

test('transparency and minimal results render with their own badge text', async () => {
  for (const [name, label] of [['classified-chatbot', 'Transparency duties'], ['classified-minimal', 'Minimal risk']]) {
    const { renderer } = await renderWith({ ok: true, result: fixture(name) });
    assert.equal(textOf(badgeOf(renderer)[0].children), label);
  }
});

test('saving to the page sends the same answers and says how to find the page again', async () => {
  const result = fixture('classified-high-risk');
  let sent;
  globalThis.__savePage = async (payload) => {
    sent = payload;
    return { ok: true, saved: { label: 'aiact-high-risk', cql: 'actpathRisk = "HIGH-RISK"', property: { riskLabel: 'HIGH-RISK', classifiedOn: '2026-12-14' } }, result };
  };
  const question = fixture('needs-input-role');
  const { renderer, text } = await renderWith((payload) => ({ ok: true, result: payload.role ? result : question }));
  await act(async () => { await choice(renderer, 'We use an AI built by someone else').props.onClick(); });
  const save = renderer.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Save to page')[0];
  assert.ok(save, 'save button shown with a result');
  await act(async () => { await save.props.onClick(); });
  assert.deepEqual(sent, { role: 'deployer' });
  assert.match(text(), /Saved on this page/);
  assert.match(text(), /aiact-high-risk/);
  assert.match(text(), /actpathRisk = "HIGH-RISK"/);
  const line = renderer.root.findAll((n) => typeof n.type === 'string' && n.props.testId === 'actpath-saved-line');
  assert.equal(line.length, 1, 'the header says once that the result is saved');
  assert.match(textOf(line[0].children), /Saved on this page on 14 Dec 2026/);
});

test('a result saved earlier is shown in the header when the panel opens', async () => {
  globalThis.__pageState = { ok: true, saved: { riskLabel: 'TRANSPARENCY', classifiedOn: '2026-12-01' } };
  const { text } = await renderWith({ ok: true, result: fixture('classified-chatbot') });
  assert.match(text(), /Saved on this page on 1 Dec 2026/);
  assert.doesNotMatch(text(), /This check gives a different result/);
  // Another answer than the saved one is said in the same line, with both levels.
  const other = await renderWith({ ok: true, result: fixture('classified-high-risk') });
  assert.match(other.text(), /Transparency duties/);
  assert.match(other.text(), /1 Dec 2026/);
  // Without a verdict on screen (here: an open question) the line stands on its own and names the saved level.
  const asking = await renderWith({ ok: true, result: fixture('needs-input-role') });
  globalThis.__pageState = undefined;
  assert.match(asking.text(), /Saved on this page: Transparency duties on 1 Dec 2026/);
});

test('a page edited after its result was saved says so, and saving again clears the warning', async () => {
  const result = fixture('classified-minimal');
  globalThis.__pageState = {
    ok: true,
    saved: { riskLabel: 'HIGH-RISK', classifiedOn: '2026-12-01' },
    freshness: { stale: true, recheck: { status: 'classified', riskLabel: 'MINIMAL', changed: true } },
  };
  globalThis.__savePage = async () => ({ ok: true, saved: { label: 'aiact-minimal', property: { riskLabel: 'MINIMAL' } }, result });
  const { renderer, text } = await renderWith({ ok: true, result });
  globalThis.__pageState = undefined;
  assert.match(text(), /This page changed after the result was saved/);
  assert.match(text(), /saved High-risk result from 1 Dec 2026 was for an earlier version/);
  assert.match(text(), /re-check of the new text says Minimal risk instead/);
  const save = renderer.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Save to page')[0];
  await act(async () => { await save.props.onClick(); });
  assert.doesNotMatch(text(), /changed after the result was saved/);
});

test('a re-check that keeps the verdict says so', async () => {
  globalThis.__pageState = { ok: true, saved: { riskLabel: 'HIGH-RISK', classifiedOn: '2026-12-01' }, freshness: { stale: true, recheck: { status: 'classified', riskLabel: 'HIGH-RISK', changed: false } } };
  const { text } = await renderWith({ ok: true, result: fixture('classified-high-risk') });
  globalThis.__pageState = undefined;
  assert.match(text(), /re-check of the new text gives the same verdict \(High-risk\)/);
});

test('a failed save shows an error box with its own retry, and the retry saves', async () => {
  const result = fixture('classified-minimal');
  let attempts = 0;
  globalThis.__savePage = async () => {
    attempts += 1;
    return attempts === 1
      ? { ok: false, code: 'forbidden', retryable: true, error: 'You do not have permission to update page properties.' }
      : { ok: true, saved: { label: 'aiact-minimal', cql: 'actpathRisk = "MINIMAL"', property: { riskLabel: 'MINIMAL' } }, result };
  };
  const { renderer, text } = await renderWith({ ok: true, result });
  const save = renderer.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Save to page')[0];
  await act(async () => { await save.props.onClick(); });
  assert.match(text(), /Not saved on this page/);
  assert.match(text(), /permission/);
  const retry = renderer.root.findAll((n) => n.type === 'SectionMessageAction' && textOf(n.children) === 'Try saving again')[0];
  await act(async () => { await retry.props.onClick(); });
  assert.match(text(), /Saved on this page/);
});

test('text that does not describe AI shows "No AI system described"; "Check anyway" forces the check and keeps forcing', async () => {
  const { renderer, text, calls } = await renderWith((payload) => (payload.force
    ? { ok: true, result: fixture('classified-minimal'), notices: [] }
    : { ok: false, status: 'error', code: 'no_ai_described', retryable: false, error: 'This page does not seem to describe an AI system, so there is nothing to check under the AI Act.' }));
  assert.match(text(), /No AI system described/);
  assert.equal(renderer.root.findAll((n) => n.type === 'RiskBadge' || n.props?.testId === 'actpath-risk-badge').length, 0);
  const button = renderer.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Check anyway')[0];
  await act(async () => { await button.props.onClick(); });
  assert.match(text(), /Minimal risk/);
  const checks = calls.filter((c) => c.key === 'classifyPage');
  assert.equal(checks.at(-1).payload.force, true);
});

test('an empty description shows guidance by its code', async () => {
  const { renderer } = await renderWith({ ok: false, status: 'error', code: 'empty_input', retryable: false, error: 'This page has no description to read yet.' });
  assert.equal(renderer.root.findAll((n) => typeof n.type === 'string' && n.props?.testId === 'actpath-empty').length, 1);
});

test('non-English text shows a warning above the result', async () => {
  const { renderer, text } = await renderWith({ ok: true, result: fixture('classified-high-risk'), notices: ['non_english'] });
  assert.equal(renderer.root.findAll((n) => typeof n.type === 'string' && n.props?.testId === 'actpath-notice-language').length, 1);
  assert.match(text(), /High-risk/);
});

test('a negated, removed or quoted text shows a check-the-wording warning above the result', async () => {
  const minimal = fixture('classified-minimal');
  const prohibited = { ...minimal, verdict: { ...minimal.verdict, label: 'PROHIBITED' } };
  const { renderer, text } = await renderWith({ ok: true, result: prohibited, notices: ['not_real_use'] });
  assert.equal(renderer.root.findAll((n) => typeof n.type === 'string' && n.props?.testId === 'actpath-notice-not-real-use').length, 1);
  assert.match(text(), /Check what this text says the AI really does/);
  assert.match(text(), /Article 5/);
  const both = await renderWith({ ok: true, result: fixture('classified-high-risk'), notices: ['non_english', 'not_real_use'] });
  assert.match(both.text(), /This text may not be in English/);
  assert.match(both.text(), /Check what this text says/);
});

test('a prohibited result carries a prominent Article 5 warning; other results do not', async () => {
  const minimal = fixture('classified-minimal');
  const prohibited = { ...minimal, verdict: { ...minimal.verdict, label: 'PROHIBITED' } };
  const { renderer, text } = await renderWith({ ok: true, result: prohibited });
  assert.equal(renderer.root.findAll((n) => typeof n.type === 'string' && n.props?.testId === 'actpath-prohibited').length, 1);
  assert.match(text(), /Article 5/);
  const other = await renderWith({ ok: true, result: minimal });
  assert.equal(other.renderer.root.findAll((n) => typeof n.type === 'string' && n.props?.testId === 'actpath-prohibited').length, 0);
});

test('a hedged prohibited verdict gets a hedged Article 5 banner', async () => {
  const minimal = fixture('classified-minimal');
  const hedged = { ...minimal, verdict: { ...minimal.verdict, label: 'PROHIBITED', plain_label: 'Potentially prohibited practice — Article 5' } };
  const { text } = await renderWith({ ok: true, result: hedged });
  assert.match(text(), /narrow exceptions/);
  assert.match(text(), /Stop before anyone uses this in the EU/);
  assert.match(text(), /Possibly prohibited/);
  assert.match(text(), /may be banned/);
});

test('non-English text with a low verdict asks for more information instead of showing Minimal; the result stays one click away', async () => {
  const { renderer, text } = await renderWith({ ok: true, result: fixture('classified-minimal'), notices: ['non_english'] });
  assert.match(text(), /ActPath needs more information/);
  assert.doesNotMatch(text(), /Minimal risk/);
  assert.doesNotMatch(text(), /This text may not be in English/, 'the language is explained once, not twice');
  const button = renderer.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Show the low-risk result anyway')[0];
  await act(async () => { button.props.onClick(); });
  assert.match(text(), /Minimal risk/);
  assert.match(text(), /This text may not be in English/);
});

test('non-English text with a serious verdict still shows it directly', async () => {
  const { text } = await renderWith({ ok: true, result: fixture('classified-high-risk'), notices: ['non_english'] });
  assert.match(text(), /High-risk/);
  assert.doesNotMatch(text(), /needs more information/);
});

test('an out-of-scope result names the Article 2 exclusion and lists no duties', async () => {
  const { renderer, text } = await renderWith({ ok: true, pageId: '1', title: 'Targeting aid', result: fixture('classified-out-of-scope') });
  const badge = badgeOf(renderer);
  assert.equal(badge.length, 1);
  assert.match(textOf(badge[0].children), /Outside the AI Act/);
  assert.match(text(), /Article 2\(3\)/);
  assert.match(text(), /not legal advice/);
  assert.doesNotMatch(text(), /answer this panel does not understand/);
});

test('the page panel creates the system dossier with the same answers and says what is left to complete', async () => {
  const result = fixture('classified-high-risk');
  let sent;
  globalThis.__createDossier = async (payload) => {
    sent = payload;
    return { ok: true, created: true, url: '/wiki/spaces/ENGS/pages/555', title: 'AI Act dossier: CV ranking', fingerprint: 'ab'.repeat(32),
      required: true, points: 23, prefilled: 1, related: 6, toComplete: 16 };
  };
  const { renderer, text } = await renderWith({ ok: true, pageId: '1', title: 'CV ranking', result });
  assert.deepEqual(tabLabels(renderer.root), ['To do', 'Why', 'Documents', 'Log']);
  await openTab(renderer.root, 'Documents');
  const button = renderer.root.findAll((n) => n.type === 'Button' && textOf(n.children) === 'Create system dossier')[0];
  assert.ok(button, 'dossier button shown with a result');
  await act(async () => { await button.props.onClick(); });
  assert.deepEqual(sent, {});
  assert.match(text(), /System dossier created/);
  assert.match(text(), /16 for the team to complete/);
  assert.match(text(), /Article 11 requires/);
  assert.ok(renderer.root.findAll((n) => n.type === 'Link' && n.props.href === '/wiki/spaces/ENGS/pages/555').length);
});

test('a high-risk result says whether Article 6(3) could apply, as a hypothetical', async () => {
  const open = fixture('classified-high-risk');
  const { renderer, text } = await renderWith({ ok: true, pageId: '1', title: 'CV converter', result: open });
  await openTab(renderer.root, 'Why');
  assert.match(text(), /Could Article 6\(3\) take this out of high-risk\?/);
  // The four tasks and the conditions are one click away.
  assert.doesNotMatch(text(), /Perform a preparatory task/);
  const more = renderer.root.findAll((n) => n.type === 'Button' && /^Show the \d+ tasks and the conditions$/.test(textOf(n.children)))[0];
  await act(async () => { more.props.onClick(); });
  assert.match(text(), /Article 6\(3\)\(d\): Perform a preparatory task/);
  assert.match(text(), /document the assessment first \(Article 6\(4\)\) and register the system \(Article 49\(2\)\)/);
  assert.match(text(), /not a finding that the exception applies/);
  const closed = { ...open, article_6_3: fixture('article-6-3-closed') };
  const second = await renderWith({ ok: true, pageId: '2', title: 'CV ranking', result: closed });
  await openTab(second.renderer.root, 'Why');
  assert.match(second.text(), /Article 6\(3\) exception: not available here/);
  assert.match(second.text(), /"ranks job applicants"/);
});
