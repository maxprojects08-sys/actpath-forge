// "Route through the AI Act" on screen: which card is open, what a press shows, a version beside the original, and a
// line that draws itself once.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';

const { RouteMap } = await importBundled('src/frontend/features/RouteMap.jsx');
const { RouteLine } = await importBundled('src/frontend/features/RouteLine.jsx');
const read = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const cases = read('route-cases');
const load = (name) => cases[name] ?? read(`route-${name}`);
const text = (node) => (typeof node === 'string' ? node : (node?.children ?? []).map(text).join(''));
const evidenceOf = (item) => ({ text: `${item.title}\n\n${item.description}`, hasLinkedWork: false });

/** The map of a saved answer, with what a test needs to look at it and to press on it. */
async function show(t, props) {
  let view;
  const element = (next) => React.createElement(RouteMap, { kind: 'issue', version: null, onClearVersion: () => {}, answers: {}, ...next });
  await act(async () => { view = TestRenderer.create(element(props)); });
  t.after(() => act(async () => view.unmount()));
  const buttons = () => view.root.findAll((node) => node.type === 'Pressable');
  return {
    view,
    root: () => view.root,
    whole: () => text(view.root),
    card: () => text(view.root.find((node) => node.type === 'Box' && node.props.testId === 'actpath-route-card')),
    names: () => buttons().map((node) => text(node).replace(/\s+/g, ' ').trim()),
    press: (start) => act(async () => { buttons().find((node) => text(node).replace(/\s+/g, ' ').trim().startsWith(start)).props.onClick(); }),
    update: (next) => act(async () => view.update(element(next))),
    colors: () => view.root.findAll((node) => node.type === 'Box' && node.props.xcss?.backgroundColor).map((node) => node.props.xcss.backgroundColor),
  };
}
const issue = (name) => { const item = load(name); return { result: item.result, evidence: evidenceOf(item), answers: item.answers ?? {} }; };

test('the map opens on the deciding station, with the words of the work item beside the words of the law', async (t) => {
  const { whole, card, names, root } = await show(t, issue('webcam'));
  assert.match(whole(), /^Route through the AI ActThe words of this work item, taken through the AI Act one question at a time\.“bored” \+ “employees”/);
  assert.deepEqual(names(), ['AI system? Art. 3(1)', 'In scope? Art. 2', 'Banned use? Art. 5 Decides', 'Product safety? Art. 6(1) Not reached',
    'High-risk use? Annex III Also matched', 'Tell people? Art. 50 Also applies', 'Possibly prohibited 2 duties as deployer']);
  assert.match(card(), /^Is it one of the practices the AI Act bans\?The words match a practice that the AI Act may ban\./);
  assert.match(card(), /This work item says“… buy a tool that watches employees through their webcam in calls and scores how engaged, bored or stressed they look, …”/);
  assert.match(card(), /The law says: Article 5\(1\)\(f\)“… the use of AI systems to infer emotions of a natural person in the areas of workplace and education institutions/);
  const strong = root().findAll((node) => node.type === 'Strong').map(text);
  assert.deepEqual(strong, ['employees', 'bored', 'infer emotions of a natural person', 'workplace and education institutions']);
  assert.match(root().find((node) => node.type === 'Link').props.href, /^https:\/\/eur-lex\.europa\.eu\//);
});

test('every station can be pressed, and a passed one shows what was looked for', async (t) => {
  const { card, press, names } = await show(t, issue('cv'));
  for (const name of names()) {
    await press(name);
    assert.ok(card().length > 60, name);
  }
  await press('Banned?');
  assert.match(card(), /ActPath found nothing in the text that points to a banned practice\.The law says: Article 5\(1\)“The following AI practices shall be prohibited:”ActPath checks for all ten, but wording it does not know can slip through:/);
  assert.match(card(), /\(f\) Reading emotions at work or school/);
  await press('Exempt?');
  assert.match(card(), /^Does the narrow exception take it out of high-risk\?No\. .*“ranks job applicants”.*profiling of natural persons/);
  await press('High-risk 8 duties');
  assert.match(card(), /^High-riskCan ship once 8 duties are met\..*and 5 more in the list below$/);
});

test('a further match at the same station takes one line', async (t) => {
  const { card, press } = await show(t, issue('webcam'));
  await press('High-risk use?');
  assert.match(card(), /“… through their webcam in calls and scores how engaged, bored or stressed they look, so managers can see who is …”The law says: Annex III, point 1\(c\)/);
  assert.match(card(), /Also: “that watches employees through their” → Annex III, point 4\(b\), “… work-related relationships …”$/);
});

test('your own answers are shown as answers, not as words of the work item', async (t) => {
  const outside = await show(t, issue('out-of-scope'));
  assert.match(outside.card(), /Your answerOnly for military, defence or national security purposes/);
  assert.doesNotMatch(outside.card(), /This work item says/);
  const toy = await show(t, issue('toy-assessed'));
  assert.match(toy.card(), /This work item says“We build a talking toy that listens to children and helps them read”Your answerAn outside body assesses the product/);
});

test('where no phrase can be quoted, the card says so and the work item itself travels', async (t) => {
  const closest = await show(t, issue('closest-example'));
  assert.match(closest.whole(), /one question at a time\.This work item/);
  assert.match(closest.card(), /No single phrase\. By its meaning, the text is closest to this example:flags teenagers as future offenders/);
  const nothing = await show(t, { ...issue('no-phrase'), kind: 'page' });
  assert.match(nothing.whole(), /one question at a time\.This page/);
  assert.match(nothing.card(), /No single phrase to quote\. ActPath read it from the text as a whole\./);
});

test('words from linked work carry the Teamwork Graph and the kind of work', async (t) => {
  const { text: own, linkedText, result } = read('route-linked-work');
  const { whole, card, root } = await show(t, { result, evidence: { text: own, linkedText, hasLinkedWork: true } });
  assert.match(whole(), /This work item and its linked work, taken through the AI Act one question at a time\./);
  assert.match(card(), /Linked work says/);
  assert.equal(text(root().find((node) => node.type === 'Lozenge')), 'Teamwork Graph: Comments');
});

test('on a page the words are the words on the page', async (t) => {
  const { whole, card } = await show(t, { ...issue('cv'), kind: 'page' });
  assert.match(whole(), /The words of this page, taken through the AI Act/);
  assert.match(card(), /This page says“We buy a tool from a vendor that reads CVs and ranks job applicants so recruiters see the best candidates first”/);
});

test('a version is drawn under the route as written, and one button leads back', async (t) => {
  const version = { id: 'speaking-time', title: 'Show speaking time per team', result: load('webcam-version').result };
  let cleared = 0;
  const props = { ...issue('webcam'), version, onClearVersion: () => { cleared += 1; } };
  const { whole, card, names, root, update } = await show(t, props);
  assert.match(whole(), /As written, “Banned use\?” decides\. In this version no station stops it\./);
  assert.match(whole(), /This version: Show speaking time per team/);
  assert.match(names().at(-1), /^As written ?Possibly prohibited ?Minimal risk ?This version ?1 duty$/);
  assert.match(card(), /^Minimal riskNo station stopped the route\./, 'the card follows the version');
  assert.doesNotMatch(card(), /employees/);
  await act(async () => { root().find((node) => node.type === 'Button' && text(node) === 'Back to the real route').props.onClick(); });
  assert.equal(cleared, 1);
  await update({ ...props, version: null });
  assert.match(card(), /^Is it one of the practices the AI Act bans\?/);
  assert.equal(root().findAll((node) => node.type === 'Button').length, 0);
});

test('a version that cannot be drawn leaves the real route on screen', async (t) => {
  const { whole, card } = await show(t, { ...issue('cv'), version: { id: 'x', title: 'Something else', result: null } });
  assert.doesNotMatch(whole(), /This version|Back to the real route/);
  assert.match(card(), /^Is the use on the AI Act’s high-risk list/);
});

test('a version that still has an open question shows the question at its station', async (t) => {
  const { result } = load('open-question');
  const { whole, card, names } = await show(t, { ...issue('product'), version: { id: 'toy', title: 'A reading toy', result } });
  assert.match(whole(), /This version has an open question at “Product safety\?”/);
  assert.ok(card().includes(result.question.question));
  assert.ok(names().some((name) => /^Product safety\? Art\. 6\(1\) Open question$/.test(name)), names().join(' | '));
  assert.match(names().at(-1), /Needs an answer/);
});

test('a station chosen for one result does not stay chosen for the next', async (t) => {
  const { card, press, update } = await show(t, issue('cv'));
  await press('In scope?');
  assert.match(card(), /^Does the AI Act cover this use/);
  await update({ ...issue('cv'), result: load('cv').result });
  assert.match(card(), /^Is the use on the AI Act’s high-risk list/);
});

test('without a verdict there is no map', async (t) => {
  for (const result of [null, undefined, { status: 'needs_input' }]) assert.equal((await show(t, { result })).view.toJSON(), null);
});

test('a second map can be placed as one small line, without labels or a card', async (t) => {
  const draw = async (result) => {
    let view;
    await act(async () => { view = TestRenderer.create(React.createElement(RouteLine, { result })); });
    t.after(() => act(async () => view.unmount()));
    return view;
  };
  assert.equal(text((await draw(load('cv').result)).root).trim(), 'High-risk');
  assert.equal(text((await draw(load('webcam').result)).root).trim(), 'Possibly prohibited');
  assert.equal((await draw(null)).toJSON(), null);
});

// ---- The line that draws itself

const quiet = { matches: false };
/** Runs a test in a browser that can be asked about reduced motion, with a clock we move by hand. */
async function inBrowser(preference, run) {
  globalThis.matchMedia = () => preference;
  mock.timers.enable({ apis: ['setTimeout'] });
  try { await run((ms) => act(async () => { mock.timers.tick(ms); })); } finally {
    mock.timers.reset();
    delete globalThis.matchMedia;
  }
}
const isLit = ({ colors }) => colors().includes('color.background.warning.bold');
// While the line is on its way the card only keeps its room, faded; once the line arrives nothing is faded any more.
const cardIsThere = ({ root }) => root().findAll((node) => node.type === 'Box' && node.props.xcss?.opacity === 'opacity.loading').length === 0;

test('the line draws itself in a second and a half, station by station, and only once per result', async (t) => {
  await inBrowser(quiet, async (tick) => {
    const props = issue('cv');
    const map = await show(t, props);
    assert.equal(isLit(map), false);
    assert.equal(cardIsThere(map), false);
    assert.doesNotMatch(map.names().join(' '), /Decides/, 'the tag comes with its stop');
    assert.equal(map.names().at(-1), 'Verdict', 'the end does not give the verdict away');
    for (let step = 0; step < 5; step += 1) await tick(188);
    assert.equal(cardIsThere(map), true, 'the card comes when the line reaches the station that decides');
    assert.match(map.names().join(' '), /Decides/);
    assert.equal(isLit(map), false, 'the verdict is still to come');
    assert.equal(map.names().at(-1), 'Verdict');
    for (let step = 0; step < 3; step += 1) await tick(188);
    assert.equal(isLit(map), true);
    assert.equal(map.names().at(-1), 'High-risk 8 duties as deployer');
    // Drawn again by a re-render, or by a panel that is opened a second time: complete at once.
    await map.update({ ...props, answers: {} });
    assert.equal(isLit(map), true);
    assert.equal(isLit(await show(t, props)), true);
  });
});

test('the words travel with the line and stop where the law catches them', async (t) => {
  await inBrowser(quiet, async (tick) => {
    const map = await show(t, issue('webcam'));
    // The row above the line has one box per station; the words stand in one of them.
    const place = () => {
      const row = map.root().findAll((node) => node.type === 'Inline').find((node) => node.children.every((child) => child.type?.displayName === 'Box' || child.type === 'Box'));
      const boxes = row.children.map((child) => text(child));
      return boxes.findIndex((words) => words.includes('“bored”'));
    };
    const seen = [place()];
    for (let step = 0; step < 8; step += 1) {
      await tick(215);
      seen.push(place());
    }
    assert.deepEqual(seen, [0, 0, 1, 2, 2, 2, 2, 2, 2]);
  });
});

test('a version draws its own line, also when the panel re-renders on the way', async (t) => {
  await inBrowser(quiet, async (tick) => {
    const written = issue('webcam');
    const map = await show(t, written);
    for (let step = 0; step < 8; step += 1) await tick(215);
    const version = { id: 'speaking-time', title: 'Show speaking time per team', result: load('webcam-version').result };
    const isGreen = () => map.colors().includes('color.background.success.bold');
    await map.update({ ...written, version });
    await map.update({ ...written, version, answers: {} });
    await tick(215);
    assert.equal(isGreen(), true, 'the first stop of the version is lit');
    assert.equal(cardIsThere(map), false, 'the verdict of the version is still to come');
    for (let step = 0; step < 8; step += 1) await tick(215);
    assert.equal(cardIsThere(map), true);
    // Back to the route as written: seen before, so it is simply there.
    await map.update(written);
    assert.equal(cardIsThere(map), true);
  });
});

test('a slow timer skips stops, so the line is never late', async (t) => {
  await inBrowser(quiet, async (tick) => {
    const map = await show(t, issue('cv'));
    const later = Date.now() + 5000;
    t.mock.method(Date, 'now', () => later);
    await tick(188);
    assert.equal(isLit(map), true);
  });
});

test('a press ends the drawing at once', async (t) => {
  await inBrowser(quiet, async () => {
    const map = await show(t, issue('cv'));
    await map.press('Banned?');
    assert.equal(isLit(map) && cardIsThere(map), true);
    assert.match(map.card(), /banned practice/);
  });
});

test('no movement with reduced motion, and none where the browser cannot be asked', async (t) => {
  await inBrowser({ matches: true }, async () => assert.equal(isLit(await show(t, issue('cv'))), true));
  assert.equal(globalThis.matchMedia, undefined);
  assert.equal(isLit(await show(t, issue('cv'))), true);
});

test('a panel closed half-way leaves no timer behind', async (t) => {
  await inBrowser(quiet, async (tick) => {
    const errors = t.mock.method(console, 'error', () => {});
    const map = await show(t, issue('cv'));
    await tick(188);
    await act(async () => map.view.unmount());
    await tick(5000);
    assert.equal(errors.mock.callCount(), 0);
  });
});
