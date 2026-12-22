// How the Jira and Confluence panels behave around the verdict: what a closed tab does, what stays on screen during a
// new check, what a saved result gives back, and how the duties open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { openPanel, openTab, tabLabels } from './support/tabs.js';
import { answeredSummary, GRAPH_CONTEXT_HEADING, optionNote, savedResult, verdictFacts } from '../src/frontend/components/model.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const { cases } = JSON.parse(readFileSync(new URL('../engine/native-oracle.json', import.meta.url)));
const recorded = (id) => { const { result } = cases.find((c) => c.id === id); return result.body ?? result; };
const { IssuePanel } = await importBundled('src/frontend/issue-panel.jsx');
const { PagePanel } = await importBundled('src/frontend/page-panel.jsx');
const { DutyList } = await importBundled('src/frontend/components/DutyList.jsx');
const { QuestionCard } = await importBundled('src/frontend/components/QuestionCard.jsx');
const { MISSING_USE } = await importBundled('src/frontend/components/MissingUse.jsx');

const highRisk = fixture('classified-high-risk');
const question = fixture('needs-input-role');
const saved = {
  riskLabel: 'HIGH-RISK', plainLabel: highRisk.verdict.plain_label, role: 'deployer', dutyCount: 8, nextDeadline: '2027-12-02',
  dutyDates: [{ date: '2025-02-02', count: 1 }, { date: '2027-12-02', count: 7 }], classifiedOn: '2026-12-14', reviewState: 'needed',
  request: { role: 'deployer', annex_iii_points: null, answers: null },
};
const textOf = (n) => (n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join(' ') : textOf(n.children));

/** Mounts a panel. `replies` maps a resolver key to its answer, or to a function of the payload. */
async function mount(t, component, replies) {
  const calls = [];
  globalThis.__invoke = async (key, payload) => {
    calls.push({ key, payload });
    const reply = replies[key];
    return (typeof reply === 'function' ? reply(payload) : reply) ?? { ok: true };
  };
  let view;
  await act(async () => { view = TestRenderer.create(React.createElement(component)); });
  t.after(async () => { await act(async () => view.unmount()); delete globalThis.__invoke; });
  const host = (testId) => view.root.findAll((n) => typeof n.type === 'string' && n.props.testId === testId);
  const button = (label) => view.root.findAll((n) => ['Button', 'LoadingButton', 'Pressable'].includes(n.type)).find((n) => textOf(n.children).trim().startsWith(label));
  return { root: view.root, calls, host, button, keys: () => calls.map((c) => c.key), text: () => textOf(view.toJSON()),
    click: async (label) => { const item = button(label); assert.ok(item, `no button "${label}"`); await act(async () => { await item.props.onClick(); }); } };
}
/** A reply that waits until the test lets it go. */
function held() {
  let release;
  const promise = new Promise((resolve) => { release = resolve; });
  return { reply: () => promise, release: (value) => act(async () => { release(value); }) };
}

test('a closed tab calls no resolver on load, also when the app builds every tab at once', async (t) => {
  const eager = { '@forge/react': fileURLToPath(new URL('./support/forge-react-eager-tabs.js', import.meta.url)) };
  const { IssuePanel: Panel } = await importBundled('src/frontend/issue-panel.jsx', eager);
  const { PagePanel: Page } = await importBundled('src/frontend/page-panel.jsx', eager);
  const { root, calls, keys } = await mount(t, Panel, {
    issueState: { ok: true, saved }, classifyIssue: { ok: true, result: highRisk }, planPreview: { ok: true, plan: null },
    reviewState: { ok: true, gated: true, status: { state: 'unreviewed' } }, graphContext: { status: 'ok', used: [], sources: [] },
  });
  assert.deepEqual(keys().sort(), ['classifyIssue', 'issueState', 'planPreview', 'tourState', 'warmUp']);
  assert.deepEqual(tabLabels(root), ['To do', 'Why', 'Review 1', 'Linked work']);
  const tabs = root.findAll((n) => n.type === 'Tabs')[0];
  const open = async (index) => { calls.length = 0; await act(async () => { tabs.props.onChange(index); }); return keys(); };
  assert.deepEqual(await open(1), [], 'the Why tab explains the answer that is there');
  assert.deepEqual((await open(2)).sort(), ['reviewState', 'verifyDecisions'], 'only the tab that is opened asks for its data');
  assert.deepEqual(await open(3), ['graphContext']);
  assert.deepEqual(await open(2), [], 'and only once');

  const page = await mount(t, Page, { pageState: { ok: true, saved }, classifyPage: { ok: true, title: 'CV ranking', result: highRisk } });
  assert.deepEqual(page.keys().sort(), ['classifyPage', 'pageState', 'warmUp']);
});

test('the header of a result that waits for a review opens the review', async (t) => {
  const waiting = { issueState: { ok: true, saved }, classifyIssue: { ok: true, result: highRisk }, reviewState: { ok: true, gated: true, status: { state: 'unreviewed' } } };
  const { root, calls, button, click } = await mount(t, IssuePanel, waiting);
  assert.match(openPanel(root), /Deployer duties/);
  calls.length = 0;
  await click('Open review');
  assert.match(openPanel(root), /Mark reviewed/);
  assert.deepEqual(calls.map((c) => c.key).sort(), ['reviewState', 'verifyDecisions'], 'it reads the review and the decision log once and nothing else');
  // Coming from another tab it works again, and a new check stays on the review.
  await openTab(root, 'Why');
  await click('Open review');
  assert.match(openPanel(root), /Mark reviewed/);
  await click('Check again');
  assert.match(openPanel(root), /Mark reviewed/);

  // Nothing to open without a review that waits: reviewed, no review asked for, nothing saved yet, or a saved result
  // that says something else and has to be saved again first.
  for (const record of [{ ...saved, reviewState: 'current' }, { ...saved, reviewState: 'not-required' }, null, { ...saved, role: 'provider' }]) {
    const other = await mount(t, IssuePanel, { ...waiting, issueState: { ok: true, saved: record } });
    assert.equal(other.button('Open review'), undefined, String(record?.reviewState));
  }
  assert.ok(button('Mark reviewed'));
});

test('a saved verdict is on screen at once, while the text is still being checked', async (t) => {
  const check = held();
  const { host, root, text } = await mount(t, IssuePanel, { issueState: { ok: true, saved }, classifyIssue: check.reply });
  assert.match(text(), /High-risk/);
  assert.match(textOf(host('actpath-saved-line')[0]), /Saved on this work item on 14 Dec 2026 +Needs human review/);
  assert.equal(host('actpath-loading').length, 1);
  assert.match(text(), /Checking the work item as it is now/);
  for (const [id, words] of [['role', /Deployer/], ['duties', /8 1 in force now/], ['date', /2 Dec 2027 \d+ days left/], ['fine', /€15 million/]]) {
    assert.match(textOf(host(`actpath-fact-${id}`)[0]), words);
  }
  // Nothing that only a fresh check can say, and nothing to act on yet.
  assert.doesNotMatch(text(), /Graph-checked|Because the text says/);
  assert.deepEqual(tabLabels(root), []);
  await check.release({ ok: true, result: highRisk });
  assert.equal(host('actpath-loading').length, 0);
  assert.match(text(), /Graph-checked/);
  assert.match(text(), /Because the text says/);
});

test('the saved record is shown for what it is: no count, date or fine it does not hold', () => {
  assert.equal(savedResult(null), null);
  assert.equal(savedResult({ riskLabel: null }), null);
  assert.deepEqual(verdictFacts(savedResult({ riskLabel: 'MINIMAL' }), '2026-12-22'), []);
  // A record from before the dates were saved knows how many duties there are, not how many apply.
  assert.deepEqual(verdictFacts(savedResult({ riskLabel: 'HIGH-RISK', dutyCount: 20 }), '2026-12-22').find((f) => f.id === 'duties'),
    { id: 'duties', label: 'Duties', value: '20', note: undefined });
});

test('when the check fails, the saved verdict stays with the error under it', async (t) => {
  const { host, text } = await mount(t, PagePanel, {
    pageState: { ok: true, saved }, classifyPage: { ok: false, code: 'api_server', retryable: true, error: 'HTTP 503' },
  });
  assert.equal(host('actpath-verdict').length, 1);
  assert.match(text(), /Saved on this page on 14 Dec 2026/);
  assert.equal(host('actpath-error').length, 1);
});

test('an edited text makes the saved verdict history: it is not shown as the answer and its answers are not reused', async (t) => {
  const check = held();
  const { calls, host, text } = await mount(t, IssuePanel, { issueState: { ok: true, saved, freshness: { stale: true } }, classifyIssue: check.reply });
  assert.equal(host('actpath-verdict').length, 0);
  assert.equal(host('actpath-stale').length, 1);
  await check.release({ ok: true, result: question });
  assert.match(text(), /One question before the verdict/);
  assert.equal(calls.filter((c) => c.key === 'classifyIssue').length, 1);
});

test('the answers of a saved result are used again, once, and can be changed', async (t) => {
  const { calls, click, text } = await mount(t, IssuePanel, {
    issueState: { ok: true, saved }, classifyIssue: ({ role }) => ({ ok: true, result: role ? highRisk : question }),
  });
  const checks = () => calls.filter((c) => c.key === 'classifyIssue').map((c) => c.payload);
  assert.deepEqual(checks(), [{}, { role: 'deployer' }]);
  assert.match(text(), /High-risk/);
  assert.match(text(), /You told us: Deployer \(you use it\)/);
  await click('Change answers');
  assert.match(text(), /One question before the verdict/);
  assert.deepEqual(checks(), [{}, { role: 'deployer' }, {}], 'asked again, not answered again');
});

for (const [name, component, thing] of [['Jira', IssuePanel, 'work item'], ['Confluence', PagePanel, 'page']]) {
  const [state, check, save] = name === 'Jira' ? ['issueState', 'classifyIssue', 'saveIssue'] : ['pageState', 'classifyPage', 'savePage'];

  test(`${name}: right after a save, "Change answers" asks the question again on the first click`, async (t) => {
    const { calls, click, text } = await mount(t, component, {
      [state]: { ok: true, saved: null }, [check]: ({ role }) => ({ ok: true, result: role ? highRisk : question }),
      [save]: { ok: true, saved: { property: saved }, result: highRisk },
    });
    await click(question.question.options.find(({ facts }) => facts.role === 'deployer').label);
    await click(`Save to ${thing}`);
    assert.match(text(), new RegExp(`Saved on this ${thing}`));
    await click('Change answers');
    assert.match(text(), /One question before the verdict/, 'the answers just saved do not come back by themselves');
    assert.deepEqual(calls.filter((c) => c.key === check).map((c) => c.payload), [{}, { role: 'deployer' }, {}]);
  });

  test(`${name}: a new check after a save can be saved again`, async (t) => {
    let result = highRisk;
    const { button, click, host } = await mount(t, component, {
      [state]: { ok: true, saved: null }, [check]: () => ({ ok: true, result }),
      [save]: { ok: true, saved: { property: { ...saved, role: highRisk.system.role, dutyCount: highRisk.duty_count } }, result: highRisk },
    });
    await click(`Save to ${thing}`);
    assert.equal(host('actpath-saved').length, 1);
    assert.equal(button(`Save to ${thing}`), undefined);
    result = fixture('classified-minimal');
    await click('Check again');
    assert.equal(host('actpath-saved').length, 0, 'the message about the earlier result is gone');
    assert.equal(button(`Save to ${thing}`).props.appearance, 'primary');
    assert.match(textOf(host('actpath-saved-line')[0]), /High-risk.*Save again to update it/);
  });
}

test('a saved result keeps its review, its log and the incident clock within reach when there is no verdict', async (t) => {
  const replies = { issueState: { ok: true, saved }, reviewState: { ok: true, gated: true, status: { state: 'unreviewed' } } };
  for (const check of [
    { ok: false, code: 'api_server', retryable: true, error: 'HTTP 503' },
    { ok: false, code: 'no_ai_described', error: 'This work item does not seem to describe an AI system.' },
    { ok: true, result: { ...question, question: { ...question.question, id: 'practice', options: [{ value: 'yes', label: 'Yes', facts: { practice: true } }] } } },
  ]) {
    const { button, host, text } = await mount(t, IssuePanel, { ...replies, classifyIssue: check });
    const kind = check.code ?? 'question';
    assert.ok(button('Mark reviewed'), kind);
    assert.equal(host('actpath-review').length, 1, kind);
    assert.match(text(), /Decision log/, kind);
    assert.match(text(), /incident/i, kind);
  }
  // With a verdict they are in the Review tab, and only there. Without a saved result there is nothing to review.
  const shown = await mount(t, IssuePanel, { ...replies, classifyIssue: { ok: true, result: highRisk } });
  assert.equal(shown.host('actpath-review').length, 0);
  await openTab(shown.root, 'Review');
  assert.equal(shown.host('actpath-review').length, 1);
  const none = await mount(t, IssuePanel, { ...replies, issueState: { ok: true, saved: null }, classifyIssue: { ok: false, code: 'no_ai_described' } });
  assert.equal(none.host('actpath-review').length, 0);
});

test('"Check again" keeps the result and the open tab on screen until the new answer is there', async (t) => {
  const again = held();
  let checks = 0;
  const { button, click, host, root, text } = await mount(t, IssuePanel, {
    issueState: { ok: true, saved: null }, classifyIssue: () => (checks++ ? again.reply() : { ok: true, result: highRisk }),
  });
  await openTab(root, 'Why');
  await act(async () => { void button('Check again').props.onClick(); });
  assert.equal(button('Checking again').props.isDisabled, true);
  assert.match(textOf(host('actpath-risk-badge')[0]), /High-risk/);
  assert.match(openPanel(root), /How we got this verdict/);
  await again.release({ ok: true, result: fixture('classified-minimal') });
  assert.match(textOf(host('actpath-risk-badge')[0]), /Minimal risk/);
  assert.ok(button('Check again'));
  assert.match(openPanel(root), /How we got this verdict/);
  assert.doesNotMatch(text(), /that ranks job applicants/);
  await click('Check again');
});

test('a review waiting for a person is visible outside its tab, and gone once it is done', async (t) => {
  let done = false;
  const { host, click, root } = await mount(t, IssuePanel, {
    issueState: { ok: true, saved }, classifyIssue: { ok: true, result: highRisk },
    reviewState: () => ({ ok: true, gated: true, status: { state: done ? 'reviewed' : 'unreviewed' }, review: done ? { reviewer: 'u2', reviewedAt: '2026-12-22', independent: true } : null }),
    markReviewed: () => { done = true; return { ok: true }; },
  });
  assert.match(textOf(host('actpath-saved-line')[0]), /Needs human review/);
  assert.ok(tabLabels(root).includes('Review 1'));
  await openTab(root, 'Review');
  await click('Mark reviewed');
  assert.match(textOf(host('actpath-saved-line')[0]), /Reviewed by a person/);
  assert.ok(tabLabels(root).includes('Review'));
});

test('nothing says "needs review" where the policy of the site asks for none', async (t) => {
  for (const [reviewAsked, line, tab] of [[false, /Saved on this work item on 14 Dec 2026\s*$/, 'Review'], [true, /Needs human review/, 'Review 1']]) {
    const panel = { classifyIssue: { ok: true, result: highRisk }, saveIssue: { ok: true, saved: { property: saved }, result: highRisk, reviewAsked } };
    const opened = await mount(t, IssuePanel, { ...panel, issueState: { ok: true, saved, reviewAsked } });
    assert.match(textOf(opened.host('actpath-saved-line')[0]), line);
    assert.ok(tabLabels(opened.root).includes(tab));
    const first = await mount(t, IssuePanel, { ...panel, issueState: { ok: true, saved: null } });
    await first.click('Save to work item');
    assert.match(textOf(first.host('actpath-saved-line')[0]), line);
    assert.ok(tabLabels(first.root).includes(tab));
  }
});

test('a verdict that comes from linked work says so in the header', async (t) => {
  const { quote } = highRisk.verdict.triggers[0];
  const because = async (description, graph) => {
    const { host, root } = await mount(t, IssuePanel, { classifyIssue: { ok: true, result: highRisk, request: { description }, graph } });
    return { line: textOf(host('actpath-because')[0]), tabs: tabLabels(root) };
  };
  const context = { status: 'ok', used: [{ id: 'comments', label: 'Comments', count: 1 }], sources: [] };
  const linked = await because(`Train the model\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: An AI ${quote} CVs`, { used: 1, context });
  assert.ok(linked.line.startsWith(`Because linked work says “…${quote}…” (Annex III point 4(a))`), linked.line);
  assert.deepEqual(linked.tabs, ['To do', 'Why', 'Review', 'Linked work 1']);
  const both = await because(`An AI ${quote} CVs\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: ${quote}`, { used: 1, context });
  assert.match(both.line, /^Because the text says/);
  const own = await because(`An AI ${quote} CVs`);
  assert.match(own.line, /^Because the text says/);
  assert.deepEqual(own.tabs, ['To do', 'Why', 'Review', 'Linked work']);
});

test('a company that buys a chatbot reads whose duty it is to tell people, next to "Minimal risk"', async (t) => {
  const { description, result } = fixture('route-cases')['chatbot-deployer'];
  const header = async (shown) => {
    const { host } = await mount(t, IssuePanel, { classifyIssue: { ok: true, result: shown, request: { description } } });
    return { badge: textOf(host('actpath-risk-badge')[0]), because: textOf(host('actpath-because')[0]) };
  };
  const bought = await header(result);
  assert.match(bought.badge, /Minimal risk/);
  assert.match(bought.because, /^People must be told that they are dealing with AI, unless that is obvious \(Article 50\(1\), because of “…[^”]*chatbot[^”]*…”\)\. That is the provider’s duty: ask yours how it is done\.$/);
  const synthetic = await header({ ...result, verdict: { ...result.verdict, triggers: [{ quote: 'AI writes the posts', phrase: 'writes', provision: 'Article 50(2)' }] } });
  assert.match(synthetic.because, /^What AI makes must carry a mark that software can read \(Article 50\(2\), because of “…AI writes the posts…”\)\. That is the provider’s duty: ask yours how it is done\.$/);
  // Nothing to say when no such words are there, and nothing twice when the duty is the company's own.
  assert.match((await header(fixture('classified-minimal'))).because, /^No higher-risk trigger/);
  assert.match((await header({ ...result, system: { ...result.system, role: 'provider' } })).because, /^No higher-risk trigger/);
});

test('a person can add a use that a "Minimal risk" text leaves out, and take it back', async (t) => {
  for (const [component, kind] of [[IssuePanel, 'classifyIssue'], [PagePanel, 'classifyPage']]) {
    const { button, calls, click, host, root } = await mount(t, component, {
      [kind]: ({ annexIiiPoints }) => ({ ok: true, title: 'Bug triage', result: annexIiiPoints ? highRisk : fixture('classified-minimal') }),
    });
    assert.equal(host('actpath-question').length, 0, 'the list is closed at first');
    await click('Is something missing?');
    assert.match(textOf(host('actpath-question')[0]), /Does the AI do one of these\?/);
    assert.doesNotMatch(textOf(host('actpath-question')[0]), /before the verdict/);
    calls.length = 0;
    await click('It rates people at work');
    assert.deepEqual(calls.filter(({ key }) => key === kind).map(({ payload }) => payload), [{ annexIiiPoints: '4(b)' }]);
    assert.match(textOf(host('actpath-risk-badge')[0]), /High-risk/);
    assert.match(textOf(host('actpath-answers')[0]), /You told us: Use: Annex III 4\(b\)/);
    assert.equal(button('Is something missing?'), undefined, 'a listed use needs no such question');
    await openTab(root, 'Why');
    assert.match(openPanel(root), /Does the AI do one of these\? Your answer: It rates people at work/);
    await click('Change answers');
    assert.match(textOf(host('actpath-risk-badge')[0]), /Minimal risk/);
  }
});

test('every use a person can add carries facts the service takes, and reads as plain words afterwards', () => {
  const taken = /ANSWERABLE_FACTS = \(([\s\S]*?)\n\)/.exec(readFileSync(new URL('../../api/forge.py', import.meta.url), 'utf8'))[1];
  assert.ok(MISSING_USE.options.length);
  assert.equal(new Set(MISSING_USE.options.map(({ value }) => value)).size, MISSING_USE.options.length);
  for (const option of MISSING_USE.options) {
    for (const key of Object.keys(option.facts)) assert.ok(key === 'annex_iii_points' || taken.includes(`"${key}"`), `${option.label}: ${key}`);
    for (const line of answeredSummary(option.facts)) assert.doesNotMatch(line, /_|\btrue\b|^annex i\b/, option.label);
    assert.match(option.note ?? optionNote(option), /^(?:Annex III \d|Article \d)/, `${option.label} names its article`);
  }
  const product = MISSING_USE.options.find(({ facts }) => facts.annex_i_product);
  assert.match(product.label, /notified body/, 'the line under the answers says that a notified body assesses the product, so the option says it first');
});

test('a long group of duties starts with five; every duty, article and detail is one click away', async () => {
  const { duties, duty_count: count } = recorded('spike-1');
  let view;
  await act(async () => { view = TestRenderer.create(React.createElement(DutyList, { duties, dutyCount: count, role: 'provider', rest: `The plan lists all ${count}.` })); });
  const rows = () => view.root.findAll((n) => n.type === 'Box' && n.props.testId === 'actpath-duty');
  const text = () => textOf(view.toJSON());
  const upcoming = duties.filter((d) => !d.in_force);
  assert.match(text(), new RegExp(`Provider duties \\(${count}\\)`));
  assert.equal(rows().length, duties.length - upcoming.length + 5);
  const all = view.root.findAll((n) => n.type === 'Button').find((n) => textOf(n.children) === `Show all ${upcoming.length}`);
  await act(async () => { all.props.onClick(); });
  assert.equal(rows().length, duties.length);
  // What applies today is open at once, the rest on demand.
  assert.ok(text().includes(duties[0].summary));
  assert.ok(!text().includes(upcoming[0].summary));
  for (const opener of view.root.findAll((n) => n.type === 'Pressable').slice(1)) await act(async () => { opener.props.onClick(); });
  for (const duty of duties) {
    assert.ok(text().includes(duty.title) && text().includes(duty.article) && text().includes(duty.summary), duty.id);
    assert.ok(view.root.findAll((n) => n.type === 'Link' && n.props.href === duty.eurlex_url).length, `${duty.article} links to EUR-Lex`);
  }
  // The control says what it does, because UI Kit has no aria-expanded.
  assert.equal(view.root.findAll((n) => n.type === 'Icon' && n.props.label === 'Hide details:').length, duties.length);
  // The API cuts a long list, and the panel says so instead of passing 12 duties off as 20.
  assert.match(text(), new RegExp(`${count - duties.length} more duties not listed here\\. The plan lists all ${count}\\.`));
});

test('a duty that rests on two articles links to both', async () => {
  const { duties } = recorded('gpai-provider');
  let view;
  await act(async () => { view = TestRenderer.create(React.createElement(DutyList, { duties, role: 'provider' })); });
  const links = view.root.findAll((n) => n.type === 'Link').map((n) => [textOf(n.children), n.props.href]);
  assert.match(links.find(([name]) => name === 'Article 53(1)')[1], /^https:\/\/eur-lex\.europa\.eu\/.+art_53/);
  assert.match(links.find(([name]) => name === 'Article 111(3)')[1], /^https:\/\/eur-lex\.europa\.eu\/.+art_111/);
});

test('a question is one heading and equal choices, and a long one keeps every word', async () => {
  for (const { question: asked } of [question, recorded('cv-sorter-no-ai')]) {
    let view;
    await act(async () => { view = TestRenderer.create(React.createElement(QuestionCard, { question: asked })); });
    const text = textOf(view.toJSON());
    for (const word of asked.question.split(/\s+/)) assert.ok(text.includes(word), word);
    const headings = view.root.findAll((n) => n.type === 'Heading');
    assert.equal(headings.length, 1);
    assert.match(textOf(headings[0].children), /\?$/);
    const choices = view.root.findAll((n) => n.type === 'Pressable');
    assert.equal(choices.length, asked.options.length);
    assert.equal(new Set(choices.map((n) => JSON.stringify(n.props.xcss))).size, 1, 'no choice looks like the right one');
    assert.equal(view.root.findAll((n) => n.type === 'Button').length, 0);
  }
});
