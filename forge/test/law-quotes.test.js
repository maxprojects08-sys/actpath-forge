import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { render } from '../scripts/export-article-quotes.mjs';
import { ARTICLE_QUOTES } from '../src/legal/article-quotes.js';
import { lawQuote } from '../src/frontend/components/model.js';

const { VerdictTrace } = await importBundled('src/frontend/components/VerdictTrace.jsx');
const text = (node) => typeof node === 'string' ? node : (node?.children ?? []).map(text).join('');

const practices = ['a', 'b', 'ba', 'bb', 'c', 'd', 'e', 'f', 'g', 'h'].map((point) => `Article 5(1)(${point})`);
const transparency = [1, 2, 3, 4].map((paragraph) => `Article 50(${paragraph})`);

test('the Article 5 and Article 50 quotes are the official text of the data file, word for word', () => {
  const { nodes } = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));
  const official = new Map(nodes.filter((node) => node.verbatim_text).map((node) => [node.id, node]));
  assert.deepEqual(Object.keys(ARTICLE_QUOTES), [...practices, ...transparency]);
  for (const [provision, quote] of Object.entries(ARTICLE_QUOTES)) {
    const [, article, paragraph, point] = /^Article (\d+)\((\d)\)(?:\((\w+)\))?$/.exec(provision);
    const node = official.get(point ? `text_art_${article}_point_${point}_par_${paragraph}` : `text_art_${article}_par_${paragraph}`);
    assert.equal(point ? quote.text : `${paragraph}. ${quote.text}`, node.verbatim_text, provision);
    assert.equal(quote.url, node.source_url);
    assert.ok(quote.url.startsWith('https://eur-lex.europa.eu/'));
  }
  assert.equal(readFileSync(new URL('../src/legal/article-quotes.js', import.meta.url), 'utf8'), render(), 'run node scripts/export-article-quotes.mjs');
});

test('a quote is cut at a word, marked when it is cut, and only given for a provision the app holds the text of', () => {
  for (const provision of [...practices, ...transparency]) {
    const { text: shown, cut, url } = lawQuote(provision);
    const whole = ARTICLE_QUOTES[provision].text;
    const kept = cut ? shown.slice(0, -1) : shown;
    assert.ok(whole.startsWith(kept), provision);
    assert.equal(cut, shown.endsWith('…'), provision);
    assert.ok(shown.length <= 331, provision);
    assert.match(whole.slice(kept.length), cut ? /^[\s,;:]/ : /^;?$/, `${provision} is cut between words`);
    assert.equal(url, ARTICLE_QUOTES[provision].url);
  }
  assert.match(lawQuote('Article 5(1)(f)').text, /except where .* for medical or safety reasons$/, 'the exception is part of the quote');
  assert.match(lawQuote('Article 5(1)(h)').text, /unless and in so far as such use is strictly necessary/);
  assert.match(lawQuote('Annex III point 4(a)').text, /^AI systems intended to be used for the recruitment/);
  for (const provision of ['Article 53 (general-purpose AI model)', 'Article 6(1) and Annex I', 'Article 5', '', undefined]) {
    assert.equal(lawQuote(provision), null, String(provision));
  }
});

test('the trace puts the law under the words that led to a prohibited practice and links to EUR-Lex', async (t) => {
  const result = {
    verdict: { label: 'PROHIBITED', legal_basis: ['Article 5(1)(f)'], triggers: [
      { quote: 'a safety component', provision: 'Article 6(1) and Annex I' },
      { quote: 'Emotion recognition of employees', provision: 'Article 5(1)(f)' },
    ] },
    system: { role: 'deployer' },
    provenance: { as_of: '2026-12-14' },
  };
  let view;
  await act(async () => { view = TestRenderer.create(React.createElement(VerdictTrace, { result })); });
  t.after(() => act(async () => view.unmount()));
  const quotes = view.root.findAll((node) => node.type === 'Text' && node.props.testId === 'actpath-law-quote');
  assert.equal(quotes.length, 1, 'no law quote is made up for a provision without one');
  assert.match(text(quotes[0]), /^The law: “the placing on the market, .*infer emotions of a natural person.*safety reasons” EUR-Lex$/);
  assert.equal(quotes[0].findByType('Link').props.href, ARTICLE_QUOTES['Article 5(1)(f)'].url);
  const steps = view.root.findAll((node) => node.type === 'Text' && node.props.testId === 'actpath-trigger').map(text);
  assert.deepEqual(steps, [
    'The text says “…Emotion recognition of employees…” → Article 5(1)(f)',
    'The text says “…a safety component…” → Article 6(1) and Annex I',
  ], 'the words behind the verdict come first');
});
