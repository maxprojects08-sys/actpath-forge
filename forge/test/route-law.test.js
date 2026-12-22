// The words of the law on the route map: every sentence and every cut must be literal text of the consolidated Act in
// data/ai_act.json, and every deciding phrase must survive the cut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emphasise, lawQuote, LOOKED_FOR, MORE_LAW, provisionLabel } from '../src/frontend/features/routeLaw.js';
import { routeOf } from '../src/frontend/features/route.js';
import { ARTICLES } from '../src/legal/articles.js';
import { ANNEX_III } from '../src/legal/annex-iii.js';

const graph = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url)));
const nodes = new Map((Array.isArray(graph.nodes) ? graph.nodes : Object.values(graph.nodes)).map((node) => [node.id, node]));
const oneLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const official = (id) => oneLine(nodes.get(id)?.verbatim_text ?? nodes.get(id)?.text ?? nodes.get(id)?.summary);

test('the sentences kept here are literal text of the Act', () => {
  for (const [provision, { text, url }] of Object.entries(MORE_LAW)) {
    const article = /^Article (\d+)/.exec(provision)[1];
    assert.ok(official(`text_art_${article}`).includes(oneLine(text)), `${provision}: ${text}`);
    assert.match(url, /^https:\/\/eur-lex\.europa\.eu\/.*CELEX:02024R1689-20260727#art_/);
  }
});

test('every quote is a literal cut that keeps the deciding phrases and ends at a word', () => {
  const sources = { ...ARTICLES, ...MORE_LAW, ...Object.fromEntries(Object.entries(ANNEX_III).map(([point, law]) => [`Annex III point ${point}`, law])) };
  let bold = 0;
  for (const [provision, { text, url }] of Object.entries(sources)) {
    const law = lawQuote(provision);
    assert.ok(law, provision);
    assert.equal(law.parts.map((part) => part.text).join(''), law.text, `${provision}: the parts make the whole`);
    const cut = law.text.replace(/^… /, '').replace(/…$/, '');
    const source = oneLine(text);
    const from = source.indexOf(cut);
    assert.ok(from >= 0, `${provision}: “${cut}” is literal`);
    assert.match(source.slice(from + cut.length), /^(?:$|[\s;,.:])/, `${provision}: the cut ends at a word`);
    assert.ok(from === 0 || /[\s(]$/.test(source.slice(0, from)), `${provision}: the cut starts at a word`);
    assert.equal(law.url, url);
    assert.ok(law.text.length < 460, `${provision}: ${law.text.length} characters on a card`);
    if (law.key) {
      assert.equal(law.parts.find((part) => part.strong)?.text.toLowerCase().includes(law.key.toLowerCase()) || law.parts.some((part) => part.strong && part.text === law.key), true, `${provision}: ${law.key} is in bold`);
      bold += 1;
    }
  }
  assert.ok(bold >= 45, `${bold} provisions have a deciding phrase`);
});

test('a provision the app has no text for gets no quote', () => {
  for (const provision of ['Article 999', 'Annex III point 9(z)', 'Annex IV', '', null, undefined]) assert.equal(lawQuote(provision), null, String(provision));
});

test('provisions are named one way, however the engine writes them', () => {
  assert.equal(provisionLabel('Annex III point 4(a)'), 'Annex III, point 4(a)');
  assert.equal(provisionLabel('Article 6(1) and Annex I'), 'Article 6(1)');
  assert.equal(provisionLabel('Article 53 (general-purpose AI model)'), 'Article 53(1)');
  assert.equal(provisionLabel('Article 5(1)(ba)'), 'Article 5(1)(ba)');
  assert.equal(provisionLabel('Something else'), null);
});

test('bold runs keep the text whole, in order, whatever overlaps', () => {
  assert.deepEqual(emphasise('One two three', ['two']), [{ text: 'One ' }, { text: 'two', strong: true }, { text: ' three' }]);
  assert.deepEqual(emphasise('One two three', ['two three', 'two', 'zero', '', undefined]), [{ text: 'One ' }, { text: 'two three', strong: true }]);
  assert.deepEqual(emphasise('One', undefined), [{ text: 'One' }]);
});

test('what ActPath looks for is complete: ten banned practices, eight areas, four transparency duties', () => {
  const marks = (id) => LOOKED_FOR[id].items.map((item) => /^\(?([a-z0-9]+)[).]/.exec(item)[1]);
  const points = [...official('text_art_5_par_1').matchAll(/\((\w+)\) the (?:placing|use)/g)].map(([, point]) => point);
  assert.deepEqual(marks('banned'), points);
  assert.deepEqual(new Set(points), new Set(Object.keys(ARTICLES).map((name) => /^Article 5\(1\)\((\w+)\)$/.exec(name)?.[1]).filter(Boolean)));
  assert.deepEqual(marks('use'), ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.deepEqual(new Set(marks('use')), new Set(Object.keys(ANNEX_III).map((point) => String(parseInt(point, 10)))));
  assert.deepEqual(marks('notice'), ['1', '2', '3', '4']);
});

test('each Article 50 duty of the legal graph stands under its own paragraph', () => {
  for (const id of ['ai_interaction_notice', 'synthetic_content_marking', 'emotion_biometric_notice', 'deepfake_disclosure']) {
    const { article } = nodes.get(id);
    const shown = routeOf({ status: 'classified', verdict: { label: 'TRANSPARENCY' }, duty_ids: [id], duty_count: 1 });
    const [match] = shown.stations.find((station) => station.id === 'notice').matches;
    assert.equal(match.provision, article);
    assert.ok(match.law.text, article);
  }
});
