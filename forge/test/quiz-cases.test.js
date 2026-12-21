// Every case of "Beat the law": what it says, the law and the source it quotes, and the engine's own answer to the same
// text. The engine's answers are stored (scripts/build_quiz.py); tests/test_quiz_cases.py and quiz.live.test.js compare
// them with the engine as it is now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASES, DOCUMENTS } from '../src/quiz/cases.js';
import { lawText, lawUrl } from '../src/quiz/law.js';
import { ANSWERS } from '../src/quiz/round.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path));
const engine = new Map(json('./fixtures/quiz-engine.json').map((item) => [item.id, item]));
const flips = json('./fixtures/quiz-flips.json');
const examples = new Map(['commission_blind_all', 'eval_commission_extra']
  .flatMap((file) => json(`../../tests/${file}.json`).cases).map((example) => [example.id, example]));
const verdictsOf = (answer) => ANSWERS.find(({ id }) => id === answer).verdicts;
const count = (answer) => CASES.filter((item) => item.answer === answer).length;

test('there are 24 different cases, and every answer is right for at least four of them', () => {
  assert.equal(CASES.length, 24);
  for (const field of ['id', 'name', 'text']) assert.equal(new Set(CASES.map((item) => item[field])).size, 24, field);
  for (const { id } of ANSWERS) assert.ok(count(id) >= 4, id);
});

for (const item of CASES) {
  test(`${item.id}: the engine gives the same answer to the same text, and to the text with one detail changed`, () => {
    const { case: asked, flip } = engine.get(item.id);
    assert.deepEqual([asked.role, asked.text], [item.role, item.text], 'run python -m scripts.build_quiz');
    assert.ok(verdictsOf(item.answer).includes(asked.label), `${item.answer}, but the engine says ${asked.label}`);
    // The provision on screen is the one that decides for the engine too. A harmless case quotes the one it stays clear of.
    if (item.answer !== 'no-special-rules') assert.ok(asked.provisions.includes(item.law.provision), asked.provisions.join());

    assert.deepEqual({ role: flip.role, text: flip.text }, flips[item.id], 'run python -m scripts.build_quiz');
    assert.notEqual(item.flip.answer, item.answer);
    assert.ok(verdictsOf(item.flip.answer).includes(flip.label), `${item.flip.answer}, but the engine says ${flip.label}`);
  });

  test(`${item.id}: the law is quoted word for word, with its link`, () => {
    const law = lawText(item.law.provision);
    for (const excerpt of item.law.quote.split(' [...] ')) {
      const at = law.indexOf(excerpt);
      assert.ok(at >= 0, excerpt);
      assert.doesNotMatch(law.slice(0, at).slice(-1) + excerpt[0], /^\p{L}\p{L}$/u, 'starts inside a word');
      assert.doesNotMatch(excerpt.slice(-1) + law.slice(at + excerpt.length)[0], /^\p{L}\p{L}$/u, 'ends inside a word');
    }
    assert.match(lawUrl(item.law.provision), /^https:\/\/eur-lex\.europa\.eu\//);
  });

  test(`${item.id}: it names the place where the Commission gives the example`, () => {
    assert.ok(item.sources.length);
    const placeIn = (doc) => (item.sources.find((source) => source.doc === doc)?.at ?? '');
    for (const { doc, at } of item.sources) assert.match(at, doc === 'draft' ? /^(pages?|paragraphs) \d/ : /^paragraphs? \d/);
    if (item.id === 'fraud-documents') return; // running text of paragraph 306, not one of the listed examples
    const { expected, paragraph, page, source_file: file = 'prohibited_practices.pdf' } = examples.get(item.example);
    // The test sets count the pages of the PDF, whose title page has no number; the screen names the printed page.
    if (file.endsWith('annex_iii.pdf')) assert.match(placeIn('draft'), new RegExp(`^pages? .*\\b${page - 1}\\b`));
    else assert.match(placeIn('prohibited'), new RegExp(`\\b${paragraph}\\b`));
    const theirs = expected.article5 ?? expected.level;
    if (theirs === 'PROHIBITED') assert.equal(item.answer, 'banned');
    else if (theirs === 'HIGH_RISK') assert.equal(item.answer, 'high-risk');
    else assert.ok(['tell-people', 'no-special-rules'].includes(item.answer), theirs);
  });
}

test('a case is short, marks the words that decide it and is told in plain words', () => {
  for (const { id, name, text, clue, why, flip } of CASES) {
    assert.ok(text.length <= 220, `${id}: ${text.length} characters`);
    assert.equal(text.split(clue).length, 2, `${id}: the marked words must be in the text once`);
    assert.ok(name.length <= 20 && why.length <= 140 && flip.text.length <= 100, id);
    for (const words of [name, text, why, flip.text]) {
      assert.doesNotMatch(words, /—|!|\billegal|complian|guarantee|legal advice|certif|\bissue\b|\bticket\b/i, `${id}: ${words}`);
    }
  }
});

test('the length of a case does not give its answer away', () => {
  const lengths = (items) => items.map(({ text }) => text.length);
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const all = mean(lengths(CASES));
  for (const { id } of ANSWERS) {
    const own = lengths(CASES.filter(({ answer }) => answer === id));
    assert.ok(Math.abs(mean(own) - all) < 0.1 * all, `${id}: ${Math.round(mean(own))} characters on average, all ${Math.round(all)}`);
    assert.ok(Math.min(...own) < 105 && Math.max(...own) > 135, `${id} has short and long cases`);
  }
});

test('the Commission documents are linked as in the README of their folder, and the draft is called a draft', () => {
  const readme = read('../../data/commission_benchmarks/README.md');
  for (const { url } of Object.values(DOCUMENTS)) assert.ok(readme.includes(`(${url})`), url);
  assert.match(DOCUMENTS.draft.name, /draft guidelines/);
});
