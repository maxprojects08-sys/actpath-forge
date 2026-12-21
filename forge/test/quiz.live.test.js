// "Beat the law" against a running engine: it must give the answer on screen for every case, and for every case with its
// one detail changed. Skipped unless ACTPATH_LIVE_URL is set (see test/rovo/attacks.live.test.js); quiz-cases.test.js
// checks the same offline with stored answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASES } from '../src/quiz/cases.js';
import { ANSWERS } from '../src/quiz/round.js';

const base = process.env.ACTPATH_LIVE_URL;
const flips = JSON.parse(readFileSync(new URL('./fixtures/quiz-flips.json', import.meta.url), 'utf8'));

async function answerOf({ role, text }) {
  const response = await fetch(`${base}/api/forge/classify`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ description: text, role }),
  });
  const { verdict } = await response.json();
  return ANSWERS.find(({ verdicts }) => verdicts.includes(verdict?.label))?.id ?? 'no answer';
}

for (const item of CASES) {
  test(`${item.id}: the running engine agrees with the quiz`, { skip: base ? false : 'set ACTPATH_LIVE_URL' }, async () => {
    assert.equal(await answerOf(item), item.answer, item.text);
    assert.equal(await answerOf(flips[item.id]), item.flip.answer, flips[item.id].text);
  });
}
