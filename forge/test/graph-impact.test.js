// "What the Teamwork Graph changed": what counts as a cause, how the text is split into linked items, and the words on
// screen. Pure functions, no engine; the texts and answers of the real engine are in graph-impact.live.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareSides, findCauses, splitItems, AT_ONCE } from '../src/graphimpact/check.js';
import { effectOf, firstDifference, outcomeOf, storyOf } from '../src/graphimpact/compare.js';
import { linkedItems, newWords, quoteOf, textWith } from '../src/graphimpact/items.js';
import { ARTICLES } from '../src/legal/articles.js';
import { describeWithContext } from '../src/twg/context.js';
import { consequence, headline, lawOf, nameOf, quietLabel, tagOf } from '../src/frontend/features/graphStory.js';

const replies = JSON.parse(readFileSync(new URL('./fixtures/graph-impact-replies.json', import.meta.url)));
const result = (label, { points = [], role = 'provider', duties = ['a'], triggers = [], understood = [] } = {}) => ({
  status: 'classified', verdict: { label, plain_label: label, triggers }, duty_count: duties.length, duty_ids: duties,
  system: { role, annex_iii_points: points.map((point_code) => ({ point_code })), understood },
});
const question = { status: 'needs_input', verdict: null, question: { id: 'role', question: 'Who builds it?', options: [] }, system: { role: null, annex_iii_points: [], understood: [] } };
const high = result('HIGH-RISK', { points: ['4(a)'], duties: ['a', 'b'] });
const minimal = result('MINIMAL');

const item = (ref, text, source = 'relatedWorkItems') => ({ id: ref, source, ref, line: `- Related work items: ${text}`, text });
/** Rules of a pretend engine: which of the words a text holds decides the answer. */
const engine = (decide) => async (text, extra) => decide((word) => text.includes(word), extra);
async function causes(decide, items) {
  const check = engine(decide);
  const sides = await compareSides({ base: 'Base text', items, check });
  const found = sides.change ? await findCauses({ base: 'Base text', items, ...sides, check }) : { story: 'same', items: [] };
  return { change: sides.change, story: found.story, complete: found.complete, effects: found.items.map(({ ref, effect }) => [ref, effect && [effect.needed, effect.enough]]), found };
}

// ---- Which item changed the outcome ---------------------------------------------------------------------------

test('no cause: the same outcome with and without the linked work runs no further check', async () => {
  let calls = 0;
  const seen = await causes(() => { calls += 1; return high; }, [item('A-1', 'one'), item('A-2', 'two')]);
  assert.deepEqual([seen.change, seen.story, calls], [null, 'same', 2]);
});

test('one cause: the verdict falls back without it, and it is enough alone', async () => {
  const seen = await causes((has) => (has('hiring') ? high : question), [item('A-1', 'hiring'), item('A-2', 'lunch')]);
  assert.equal(seen.change, 'verdict');
  assert.equal(seen.story, 'one');
  assert.deepEqual(seen.effects, [['A-1', [true, true]], ['A-2', null]]);
});

test('two redundant causes: neither is needed, each is enough', async () => {
  const seen = await causes((has) => (has('hiring') || has('recruit') ? high : minimal), [item('A-1', 'hiring'), item('A-2', 'recruit'), item('A-3', 'lunch')]);
  assert.equal(seen.story, 'any');
  assert.deepEqual(seen.effects, [['A-1', [false, true]], ['A-2', [false, true]], ['A-3', null]]);
});

test('two causes that only work together: each is needed, neither is enough', async () => {
  const seen = await causes((has) => (has('hiring') && has('we buy') ? high : question), [item('A-1', 'hiring'), item('A-2', 'we buy'), item('A-3', 'lunch')]);
  assert.deepEqual([seen.story, seen.complete], ['together', true]);
  assert.deepEqual(seen.effects, [['A-1', [true, false]], ['A-2', [true, false]], ['A-3', null]]);
  assert.equal(seen.found.checks, 9, 'one more check shows that the two reach the verdict without the third');
});

test('a fact that two items share is needed, though neither of them is: they are not called without effect', async () => {
  // The epic brings the use. Who builds the AI is said twice, so leaving out one of the two changes nothing.
  const seen = await causes((has) => (has('hiring') && has('we build') ? high : question), [item('A-1', 'hiring'), item('A-2', 'we build it'), item('A-3', 'we build and run it')]);
  assert.deepEqual([seen.story, seen.complete], ['one', false]);
  assert.deepEqual(seen.effects, [['A-1', [true, false]], ['A-2', null], ['A-3', null]]);
  assert.deepEqual([quietLabel(true, 2), quietLabel(false, 2), quietLabel(false, 1)], ['No effect on the verdict', 'Not decisive on their own', 'Not decisive on its own']);
  // The same with two needed items: they alone do not reach the verdict, so it is not "these two together".
  const more = await causes((has) => (has('hiring') && has('vendor') && has('we buy') ? high : question),
    [item('A-1', 'hiring'), item('A-2', 'vendor'), item('A-3', 'we buy one'), item('A-4', 'we buy two')]);
  assert.deepEqual([more.story, more.complete], ['several', false]);
});

test('any two of three: no single item is a cause, and the screen says so', async () => {
  const two = (has) => ['x1', 'x2', 'x3'].filter(has).length >= 2;
  const seen = await causes((has) => (two(has) ? high : minimal), [item('A-1', 'x1'), item('A-2', 'x2'), item('A-3', 'x3')]);
  assert.deepEqual([seen.story, seen.complete], ['none', false]);
  assert.deepEqual(seen.effects.map(([, effect]) => effect), [null, null, null]);
  assert.match(headline({ story: 'none', items: seen.found.items, rest: null }), /No single linked item explains the difference/);
});

test('an added Annex III point or a change of duties is told apart from a change of verdict', () => {
  const both = result('HIGH-RISK', { points: ['5(b)', '4(a)'], duties: ['a', 'b'] });
  const sameUses = result('HIGH-RISK', { points: ['4(a)', '5(b)'], duties: ['a', 'b'] });
  assert.equal(firstDifference(outcomeOf(high), outcomeOf(both)), 'uses');
  assert.equal(firstDifference(outcomeOf(both), outcomeOf(sameUses)), null, 'the order of the points is not a difference');
  assert.equal(firstDifference(outcomeOf(high), outcomeOf(result('HIGH-RISK', { points: ['4(a)'], role: 'deployer', duties: ['a'] }))), 'duties');
  assert.equal(firstDifference(outcomeOf(question), outcomeOf(high)), 'verdict');
  assert.equal(outcomeOf(null), null);
  // An item that only adds a point is no cause of the verdict: it is reported at its own level.
  const effect = effectOf({ alone: outcomeOf(question), all: outcomeOf(both), without: outcomeOf(high), only: outcomeOf(question) });
  assert.deepEqual(effect, { level: 'uses', needed: true, enough: false });
  assert.equal(storyOf('verdict', [{ level: 'verdict', needed: true, enough: true }, effect], true), 'one');
  // Where the verdict is the same with and without the linked work, an item is judged by what did change.
  const without = outcomeOf(result('OUT OF SCOPE'));
  assert.equal(effectOf({ alone: outcomeOf(high), all: outcomeOf(both), without, only: outcomeOf(high) }).level, 'uses');
  assert.equal(tagOf({ effect, without: high }, { all: both }), 'Added Annex III 5(b)');
});

test('a verdict the engine hedges is not the same as a plain ban', () => {
  const hedged = { ...result('PROHIBITED'), verdict: { label: 'PROHIBITED', plain_label: 'Potentially prohibited practice' } };
  assert.equal(outcomeOf(hedged).verdict, 'POSSIBLY PROHIBITED');
});

// ---- Limits ---------------------------------------------------------------------------------------------------

/** The comparison of `items` with a check that counts its calls: `decide(text)` answers. */
async function compared(items, decide) {
  const seen = { calls: 0, running: 0, peak: 0 };
  const check = async (text) => {
    seen.calls += 1; seen.running += 1; seen.peak = Math.max(seen.peak, seen.running);
    await new Promise((resolve) => { setTimeout(resolve, 1); });
    seen.running -= 1;
    return decide(text);
  };
  const sides = await compareSides({ base: 'Base text', items, check });
  return { ...seen, ...await findCauses({ base: 'Base text', items, ...sides, check }), get calls() { return seen.calls; }, get peak() { return seen.peak; } };
}
const hiringTrigger = { phrase: 'job applicants', provision: 'Annex III point 4(a)' };

test('thirty linked items: the one with matched words is tested alone, the others as one group', async () => {
  const items = Array.from({ length: 30 }, (_, index) => item(`A-${index + 1}`, index === 20 ? 'We rank job applicants' : `note ${index}`));
  const found = result('HIGH-RISK', { points: ['4(a)'], triggers: [hiringTrigger] });
  const seen = await compared(items, (text) => (text.includes('job applicants') ? found : minimal));
  // Alone, with all, only this item, all but this item. The last two are the group of the others the other way round.
  assert.deepEqual([seen.calls, seen.checks], [4, 4]);
  assert.deepEqual([seen.story, seen.complete], ['one', true]);
  assert.deepEqual(seen.items.map(({ ref, effect }) => [ref, effect.enough]), [['A-21', true]]);
  assert.deepEqual([seen.rest.items.length, seen.rest.effect], [29, null]);
});

test('the most checks one comparison can take: 16, never more than 6 at once', async () => {
  // Eight items with matched words, none of them enough or needed, and the role question open.
  const items = Array.from({ length: 8 }, (_, index) => item(`A-${index}`, `job applicants x${index}`));
  const found = result('HIGH-RISK', { points: ['4(a)'], triggers: [hiringTrigger] });
  const seen = await compared(items, (text) => ((text.match(/x\d/g) ?? []).length >= 4 ? found : question));
  assert.ok(seen.checks <= 16, `${seen.checks} checks`);
  assert.ok(seen.peak <= AT_ONCE, `${seen.peak} at once`);
  assert.equal(seen.items.length, 5);
  assert.equal(seen.rest.items.length, 3);
});

test('the items with matched words are tested one by one, those behind the provision first, in reading order', () => {
  const items = ['a', 'b', 'we build', 'c', 'd', 'job applicants'].map((text, index) => item(`A-${index}`, text));
  const all = result('HIGH-RISK', { triggers: [hiringTrigger], understood: [{ phrase: 'we build', fact: 'You build the AI' }] });
  const refs = ({ single, rest }) => [single.map(({ ref }) => ref), rest.length];
  assert.deepEqual(refs(splitItems(items, 'Base text', all)), [['A-2', 'A-5'], 4]);
  assert.deepEqual(refs(splitItems(items, 'Base text', all, 1)), [['A-5'], 5]);
  // The rules also match by meaning. Without a matched word there is nothing to go by, so the first ones are tested.
  assert.deepEqual(refs(splitItems(items, 'Base text', high)), [['A-0', 'A-1', 'A-2', 'A-3', 'A-4'], 1]);
});

test('a group that matters is opened when it is small, and named as a group when it is not', async () => {
  const found = result('HIGH-RISK', { points: ['4(a)'], triggers: [hiringTrigger] });
  // "sorting people" counts here without a word the engine reports, as a match by meaning would.
  const decide = (text) => (text.includes('job applicants') && text.includes('sorting people') ? found : minimal);
  const small = await compared([item('A-1', 'job applicants'), item('A-2', 'lunch'), item('A-3', 'sorting people')], decide);
  assert.deepEqual([small.story, small.rest, small.items.map(({ effect }) => effect?.needed ?? null)], ['together', null, [true, null, true]]);
  const large = await compared([item('A-1', 'job applicants'), ...Array.from({ length: 6 }, (_, index) => item(`B-${index}`, index ? `note ${index}` : 'sorting people'))], decide);
  assert.deepEqual([large.story, large.items.length, large.rest.items.length, large.rest.effect.needed], ['together', 1, 6, true]);
  assert.equal(headline({ ...large, alone: minimal, all: { ...found, basis: [] }, change: 'verdict', items: [{ kind: 'comment', words: [], effect: large.items[0].effect }] }),
    'It takes a comment on it and 6 other linked items together to reach this verdict.');
});

test('one failed check leaves one item not checked; the time limit leaves the rest not checked', async () => {
  const items = [item('A-1', 'hiring'), item('A-2', 'lunch'), item('A-3', 'dinner')];
  const check = async (text) => {
    if (text.includes('lunch') && !text.includes('hiring') && !text.includes('dinner')) throw new Error('busy');
    return text.includes('hiring') ? high : minimal;
  };
  const sides = await compareSides({ base: 'Base text', items, check });
  const seen = await findCauses({ base: 'Base text', items, ...sides, check });
  assert.deepEqual(seen.items.map(({ effect }) => effect === undefined), [false, true, false]);
  assert.equal(seen.story, 'one');

  const stuck = await findCauses({ base: 'Base text', items, ...sides, check: () => new Promise(() => {}), timeLimitMs: 5 });
  assert.ok(stuck.items.every(({ effect }) => effect === undefined));
  assert.deepEqual([stuck.checks, stuck.complete], [2, false]);
  assert.match(headline({ story: stuck.story, items: stuck.items, rest: null }), /stopped before it could be traced to one item/);
});

test('with one of its two checks missing, an item is a cause if the other one shows it, and never without effect', () => {
  const [open, found] = [outcomeOf(question), outcomeOf(high)];
  assert.deepEqual(effectOf({ alone: open, all: found, without: null, only: found }), { level: 'verdict', needed: false, enough: true });
  assert.deepEqual(effectOf({ alone: open, all: found, without: open, only: null }), { level: 'verdict', needed: true, enough: false });
  assert.equal(effectOf({ alone: open, all: found, without: found, only: null }), undefined);
  assert.equal(effectOf({ alone: open, all: found, without: null, only: open }), undefined);
  assert.equal(effectOf({ alone: open, all: found, without: found, only: open }), null);
});

test('either side of the comparison failing ends it', async () => {
  await assert.rejects(compareSides({ base: 'Base text', items: [item('A-1', 'x')], check: async (text) => { if (text.includes('x')) throw new Error('down'); return high; } }), /down/);
});

// ---- The text, item by item -----------------------------------------------------------------------------------

const context = {
  sources: [
    { id: 'relatedWorkItems', label: 'Related work items', status: 'ok', items: [
      { ref: 'PLAT-1', url: 'https://example.atlassian.net/browse/PLAT-1', text: 'Hiring assistant — We build an AI that ranks job applicants.' },
      { ref: 'PLAT-2', url: null, text: 'Feature store' }] },
    { id: 'comments', label: 'Comments', status: 'partial', items: [{ ref: '10231', url: null, text: 'HR decides.' }] },
    { id: 'goals', label: 'Goals', status: 'error', items: [] },
  ],
};

test('the checked text splits back into its linked items, and any subset is written the same way', () => {
  const { description, used } = describeWithContext('  Train the model  ', context);
  const { base, items } = linkedItems('Train the model', description, used);
  assert.deepEqual(items.map(({ source, ref, text }) => [source, ref, text]), [
    ['relatedWorkItems', 'PLAT-1', 'Hiring assistant — We build an AI that ranks job applicants.'],
    ['relatedWorkItems', 'PLAT-2', 'Feature store'],
    ['comments', '10231', 'HR decides.'],
  ]);
  assert.equal(items[0].url, 'https://example.atlassian.net/browse/PLAT-1');
  assert.equal(textWith(base, items), description, 'the text with every item is the text behind the verdict on screen');
  assert.equal(textWith(base, []), 'Train the model');
  const comment = { sources: [context.sources[1]] };
  assert.equal(textWith(base, [items[2]]), describeWithContext('Train the model', comment).description);
  // A source of which an item was read from Jira is marked; the others say nothing.
  const asked = { sources: context.sources.map((source, index) => (index ? source : { ...source, items: source.items.map((item) => ({ ...item, via: 'jira' })) })) };
  assert.deepEqual(describeWithContext('Train the model', asked).used.map(({ via }) => via), used.map((_, index) => (index ? undefined : 'jira')));
});

test('a line is never credited to the wrong item', () => {
  const { description, used } = describeWithContext('Train the model', context);
  assert.equal(linkedItems('Another text', description, used), null);
  assert.equal(linkedItems('Train the model', `${description}\n- Comments: smuggled`, used), null);
  assert.equal(linkedItems('Train the model', description, used.slice(0, 1)), null);
  assert.equal(linkedItems('Train the model', 'Train the model', []), null);
  // A work item that quotes the heading itself keeps its own lines in its own text.
  const quoted = 'Context from Teamwork Graph (linked work, comments, goals and documents):\n- Comments: my own words';
  const own = describeWithContext(quoted, context);
  assert.deepEqual(linkedItems(quoted, own.description, own.used).items.map(({ ref }) => ref), ['PLAT-1', 'PLAT-2', '10231']);
});

test('matched words count only when the linked item has them and the work item does not', () => {
  const all = result('HIGH-RISK', { triggers: [{ phrase: 'hiring', provision: 'Annex III point 4(a)' }, { phrase: 'cvs', provision: 'Annex III point 4(a)' }],
    understood: [{ phrase: 'we build', fact: 'You build the AI' }, { phrase: 'similar to: rank people', fact: 'Ranking' }, { phrase: 'hr', fact: 'HR and workplace admin' }] });
  const words = (text, base) => newWords({ text }, base, [all, null]).map(({ phrase }) => phrase);
  assert.deepEqual(words('Hiring assistant — We build it for three teams', 'Train the model'), ['hiring', 'we build'], '"three" does not hold "hr"');
  assert.deepEqual(words('Hiring assistant', 'Our HIRING plan'), []);
  assert.deepEqual(words('We rank CVs', 'Train the model'), ['CVs'], 'shown as the item writes it');
});

test('the quote is the sentence with most of the matched words, marked where they are', () => {
  const read = (parts) => parts?.map(({ text, match }) => (match ? `[${text}]` : text)).join('');
  assert.equal(read(quoteOf('It starts soon. We build an AI that ranks CVs. We build more.', ['we build', 'cvs'])), '[We build] an AI that ranks [CVs].');
  assert.equal(read(quoteOf('It starts soon. We build an AI that ranks CVs.', ['we build', 'cvs'], ['we build'])), '[We build] an AI that ranks CVs.', 'only the words the screen explains are marked');
  assert.equal(read(quoteOf('It is in-house work. We build it. An AI ranks CVs for recruiters. It starts in May.', ['we build', 'cvs', 'recruiters'], ['we build'])),
    '[We build] it. An AI ranks CVs for recruiters.', 'a sentence next to it comes along for a word the screen explains');
  assert.equal(read(quoteOf(`We build it. ${'We plan with care. '.repeat(12)}An AI ranks CVs for recruiters.`, ['we build', 'cvs', 'recruiters'], ['we build'])),
    'An AI ranks CVs for recruiters.', 'but not when the quote gets long');
  assert.equal(quoteOf('Nothing here.', ['hiring']), null);
  const long = quoteOf(`${'We plan the work for next year and '.repeat(8)}rank job applicants ${'with care and '.repeat(12)}`, ['job applicants'], undefined, 120);
  assert.equal(long.filter(({ match }) => match).length, 1);
  assert.ok(read(long).length <= 126 && read(long).startsWith('…') && read(long).endsWith('…'), read(long));
  assert.equal(read(quoteOf('c++ (beta) reads faces', ['c++ (beta)'])), '[c++ (beta)] reads faces', 'a phrase is text, not a pattern');
});

// ---- The words on screen --------------------------------------------------------------------------------------

const joiner = (text) => text.replaceAll('\u2060', '');
const said = (impact) => consequence(impact)?.map(({ text }) => text).join('') ?? null;

test('the headline and the second sentence, for every real reply', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(replies).map(([name, reply]) => [name, [joiner(headline(reply)), reply.change ? said(reply) : null]])), {
    sample: ['On its own, this work item never mentions “hiring”. Its epic PLAT-33510 does.',
      'If you answer “We build it, or have it built, under our name”, this work item alone comes out as Minimal risk, with 1 duty instead of 20.'],
    unseen: ['On its own, this work item does not seem to describe an AI system. Its epic PLAT-33510 does.', 'Without the Teamwork Graph, this check would have said No AI system described.'],
    asked: ['On its own, this work item never mentions “hiring”. Its epic PLAT-33510 does.', 'Without the Teamwork Graph, this check would have said Minimal risk.'],
    answers: ['On its own, this work item does not say who builds the AI. Its epic HR-1 does.', 'The linked work answers that question, so nobody has to.'],
    epic: ['On its own, this work item never mentions “hiring”. Its epic PLAT-33510 does.',
      'If you answer “We build it, or have it built, under our name”, this work item alone comes out as Minimal risk, with 1 duty instead of 20.'],
    comment: ['On its own, this work item never mentions “emotions”. A comment on it does.', 'Without the Teamwork Graph, this check would have said Minimal risk.'],
    together: ['It takes two linked items together: its epic PLAT-33510 says “hiring” and a comment on it says “we buy”.',
      'If you answer “We use an AI built by someone else”, this work item alone comes out as Minimal risk, with 1 duty instead of 8.'],
    any: ['Its epic PLAT-33510 and its goal “Hire faster in 2027” each lead to this verdict on their own.',
      'Without the Teamwork Graph, this check would have said Minimal risk.'],
    shared: ['On its own, this work item never mentions “hiring”. Its epic PLAT-33510 does.',
      'If you answer “We build it, or have it built, under our name”, this work item alone comes out as Minimal risk, with 1 duty instead of 20.'],
    same: ['The verdict is High-risk with or without its 2 linked items. This work item says enough on its own.', null],
    many: ['On its own, this work item never mentions “hiring”. Its epic PLAT-33510 does.',
      'If you answer “We build it, or have it built, under our name”, this work item alone comes out as Minimal risk, with 1 duty instead of 20.'],
  });
});

const side = (label, { points = [], role = 'provider', duties = 1, basis = [] } = {}) => ({ status: 'classified', verdict: { label, plain_label: label }, duty_count: duties,
  system: { role, annex_iii_points: points.map((point_code) => ({ point_code })) }, basis, question: null });
const open = { status: 'needs_input', verdict: null, duty_count: 0, system: { role: null, annex_iii_points: [] }, basis: [], question: { id: 'role', question: 'Who builds it?' } };
const cause = (level, more = {}) => ({ kind: 'workItem', key: 'AI-7', type: 'Epic', relation: 'parent', title: 'Plan', words: [], effect: { level, needed: true, enough: true }, ...more });

test('without a matched phrase the headline falls back to what was measured', () => {
  const impact = (alone, all, change, item) => ({ alone, all, change, story: 'one', items: [item], rest: null });
  const line = (...args) => joiner(headline(impact(...args)));
  assert.equal(line(open, side('MINIMAL'), 'verdict', cause('verdict')), 'On its own, this work item is not enough to decide. With its epic AI-7, it is.');
  assert.equal(line(side('HIGH-RISK'), side('OUT OF SCOPE'), 'verdict', cause('verdict')), 'On its own, this work item comes out as High-risk. With its epic AI-7, it comes out as Outside the AI Act.');
  assert.equal(line(open, side('HIGH-RISK'), 'verdict', cause('verdict', { effect: { level: 'verdict', needed: true, enough: false } })), 'Without its epic AI-7, this check would not have said High-risk.');
  assert.equal(line(open, side('HIGH-RISK'), 'verdict', cause('verdict', { words: [{ phrase: 'we build', fact: 'You build the AI, or have it built, under your name' }] })),
    'On its own, this work item does not say who builds the AI. Its epic AI-7 does.');
  assert.equal(line(side('HIGH-RISK', { points: ['4(a)'] }), side('HIGH-RISK', { points: ['4(a)', '5(b)'] }), 'uses', cause('uses')), 'The verdict is High-risk either way, but its epic AI-7 changes the use it rests on.');
  assert.equal(line(side('HIGH-RISK'), side('HIGH-RISK'), 'duties', cause('duties')), 'The verdict is High-risk either way, but its epic AI-7 changes the duties.');
});

test('several causes: two are named, more are counted, and two comments are told apart', () => {
  const say = (story, items, change = 'verdict', rest = null) => joiner(headline({ alone: side('MINIMAL'), all: side('HIGH-RISK'), change, story, items, rest }));
  const epic = cause('verdict', { words: [{ phrase: 'hiring', provision: 'Annex III point 4(a)' }] });
  const comment = (phrase) => cause('verdict', { kind: 'comment', key: undefined, words: phrase ? [{ phrase, fact: 'You use an AI built by someone else' }] : [] });
  assert.equal(say('any', [epic, comment('we buy')]), 'Its epic AI-7 and a comment on it each lead to this verdict on their own.');
  assert.equal(say('any', [comment('a'), comment('b')]), 'Two comments on it each lead to this verdict on their own.');
  assert.equal(say('any', [epic, comment('a'), comment('b')]), 'Three linked items each lead to this verdict on their own.');
  assert.equal(say('together', [epic, comment('we buy')]), 'It takes two linked items together: its epic AI-7 says “hiring” and a comment on it says “we buy”.');
  assert.equal(say('together', [comment('a'), comment('b')]), 'It takes two linked items together: one comment on it says “a” and another says “b”.');
  assert.equal(say('together', [epic, comment(null)]), 'It takes its epic AI-7 and a comment on it together to reach this verdict.', 'nothing is quoted when one of them has no matched words');
  assert.equal(say('together', [epic, comment('a'), comment('b')]), 'It takes three linked items together to reach this verdict.');
  assert.equal(say('several', [epic, comment('a')]), 'Its epic AI-7 and a comment on it made the difference.');
  assert.equal(say('several', [epic, comment('a')], 'verdict', { items: Array(9).fill({}), effect: epic.effect }), 'Several linked items made the difference.', 'a group is not counted as one item');
  const uses = { effect: { level: 'uses', needed: true, enough: false } };
  assert.equal(say('together', [{ ...epic, ...uses }, { ...comment('a'), ...uses }], 'uses'), 'The verdict is High-risk either way, but its epic AI-7 and a comment on it together change the use it rests on.');
});

test('the second sentence says what is at stake, and nothing when the cards say it all', () => {
  const high8 = side('HIGH-RISK', { points: ['4(a)'], role: 'deployer', duties: 8 });
  const high20 = side('HIGH-RISK', { points: ['4(a)'], role: 'provider', duties: 20 });
  assert.equal(said({ alone: open, all: high20, change: 'verdict', answered: null }), null);
  assert.equal(said({ alone: open, all: high20, change: 'verdict', answered: { ...high20, same: true, option: 'We build it' } }), 'The linked work answers that question, so nobody has to.');
  assert.equal(said({ alone: high8, all: high20, change: 'duties' }), 'With its linked work you are the provider, not the deployer: 20 duties instead of 8.');
  assert.equal(said({ alone: high8, all: { ...high8, duty_count: 9 }, change: 'duties' }), 'The linked work changes what applies: 9 duties instead of 8.');
  assert.equal(said({ alone: high8, all: high8, change: 'duties' }), 'The number of duties stays the same, but not every duty does.');
  assert.equal(said({ alone: high8, all: side('HIGH-RISK', { points: ['4(a)', '5(b)'] }), change: 'uses' }), 'The linked work adds Annex III 5(b).');
  assert.equal(said({ alone: side('HIGH-RISK', { points: ['4(a)', '5(b)'] }), all: high8, change: 'uses' }), 'The linked work takes away Annex III 5(b).');
});

test('the same outcome is one honest line, also when the verdict needs no words', () => {
  const same = (label, linked) => headline({ story: 'same', linked, alone: side(label), all: side(label), items: [] });
  assert.equal(same('MINIMAL', 1), 'The verdict is Minimal risk with or without its linked item. Nothing in its linked work changes it.');
  assert.equal(same('TRANSPARENCY', 3), 'The verdict is Transparency duties with or without its 3 linked items. This work item says enough on its own.');
});

test('a linked item is called an epic only when Jira says it is one', () => {
  const name = (more) => joiner(nameOf({ kind: 'workItem', key: 'AI-7', ...more }));
  assert.equal(name({ type: 'Epic', relation: 'parent' }), 'its epic AI-7');
  assert.equal(name({ type: null, relation: 'parent' }), 'its parent AI-7');
  assert.equal(name({ type: 'Story', relation: 'parent' }), 'its parent AI-7');
  assert.equal(name({ type: 'Sub-task', relation: 'child' }), 'its sub-task AI-7');
  assert.equal(name({ type: 'Story', relation: 'child' }), 'its child story AI-7');
  assert.equal(name({ type: 'Bug', relation: 'linked' }), 'the linked bug AI-7');
  assert.equal(name({ type: 'Kundenauftrag', relation: 'linked' }), 'the linked work item AI-7');
  assert.equal(nameOf({ kind: 'page', title: 'Candidate ranking model specification for the new recruiting service' }), 'the linked page “Candidate ranking model specification for the new recruiting…”');
  assert.equal(nameOf({ kind: 'pullRequest', title: 'Add the CV parser' }), 'the linked pull request “Add the CV parser”');
});

test('the law is quoted from the official text, up to the clause that says what it is about', () => {
  assert.equal(lawOf('Annex III point 4(a)').text, 'AI systems intended to be used for the recruitment or selection of natural persons…');
  assert.equal(lawOf('Annex III point 1(c)').text, 'AI systems intended to be used for emotion recognition.', 'a whole sentence has no dots after it');
  assert.equal(lawOf('Annex III point 1(a)').text, 'remote biometric identification systems.', 'the second sentence is an exception, not the use');
  assert.match(lawOf('Annex III point 6(a)').text, /to assess the risk of a natural person becoming the victim of criminal offences/, 'not only the list of authorities');
  assert.equal(lawOf('Article 5(1)(f)').text, '…the use of AI systems to infer emotions of a natural person in the areas of workplace and education institutions…');
  assert.match(lawOf('Article 50(1)').text, /^Providers shall ensure .* are informed that they are interacting with an AI system…$/);
  assert.match(lawOf('Article 5(1)(f)').url, /^https:\/\/eur-lex\.europa\.eu\//);
  assert.equal(lawOf('Article 53 (general-purpose AI model)'), null);
  assert.equal(lawOf(undefined), null);
  // Word for word: without the dots, every quote is a piece of the text we hold.
  for (const [provision, { text }] of Object.entries(ARTICLES).filter(([name]) => /^Article (5|50)\(/.test(name))) {
    assert.ok(text.includes(lawOf(provision).text.replaceAll('…', '')), provision);
  }
});
