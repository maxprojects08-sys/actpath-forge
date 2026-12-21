// "What the Teamwork Graph changed": what counts as a cause, how the text is split into linked items, and the words on
// screen. Pure functions, no engine; the texts and answers of the real engine are in graph-impact.live.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareSides, findCauses, splitItems, AT_ONCE } from '../src/graphimpact/check.js';
import { effectOf, firstDifference, outcomeOf, storyOf } from '../src/graphimpact/compare.js';
import { linkedItems, newWords, quoteOf, textWith } from '../src/graphimpact/items.js';
import { describeWithContext } from '../src/twg/context.js';
import { consequence, headline, lawOf, nameOf, tagOf } from '../src/frontend/features/graphStory.js';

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
  return { change: sides.change, story: found.story, effects: found.items.map(({ ref, effect }) => [ref, effect && [effect.needed, effect.enough]]), found };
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
  const seen = await causes((has) => (has('hiring') && has('we buy') ? high : question), [item('A-1', 'hiring'), item('A-2', 'we buy')]);
  assert.equal(seen.story, 'together');
  assert.deepEqual(seen.effects, [['A-1', [true, false]], ['A-2', [true, false]]]);
});

test('any two of three: no single item is a cause, and the screen says so', async () => {
  const two = (has) => ['x1', 'x2', 'x3'].filter(has).length >= 2;
  const seen = await causes((has) => (two(has) ? high : minimal), [item('A-1', 'x1'), item('A-2', 'x2'), item('A-3', 'x3')]);
  assert.equal(seen.story, 'none');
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
  assert.equal(storyOf('verdict', [{ level: 'verdict', needed: true, enough: true }, effect]), 'one');
  assert.equal(tagOf({ effect, without: high }, both), 'Added Annex III 5(b)');
});

test('a verdict the engine hedges is not the same as a plain ban', () => {
  const hedged = { ...result('PROHIBITED'), verdict: { label: 'PROHIBITED', plain_label: 'Potentially prohibited practice' } };
  assert.equal(outcomeOf(hedged).verdict, 'POSSIBLY PROHIBITED');
});

// ---- Limits ---------------------------------------------------------------------------------------------------

test('thirty linked items: at most 14 checks, 6 at once, the likely ones one by one and the rest as one group', async () => {
  const items = Array.from({ length: 30 }, (_, index) => item(`A-${index + 1}`, index === 20 ? 'We rank job applicants' : `note ${index}`));
  const found = result('HIGH-RISK', { points: ['4(a)'], triggers: [{ phrase: 'job applicants', provision: 'Annex III point 4(a)' }] });
  let running = 0;
  let peak = 0;
  let calls = 0;
  const check = async (text) => {
    calls += 1; running += 1; peak = Math.max(peak, running);
    await new Promise((resolve) => { setTimeout(resolve, 1); });
    running -= 1;
    return text.includes('job applicants') ? found : minimal;
  };
  const sides = await compareSides({ base: 'Base text', items, check });
  const seen = await findCauses({ base: 'Base text', items, ...sides, check });
  assert.ok(calls <= 14, `${calls} checks`);
  assert.ok(peak <= AT_ONCE, `${peak} at once`);
  assert.equal(seen.checks, calls);
  assert.equal(seen.story, 'one');
  assert.deepEqual(seen.items.filter(({ effect }) => effect).map(({ ref }) => ref), ['A-21']);
  assert.deepEqual(seen.rest, { count: 25, effect: null });
});

test('the items with matched words are tested one by one before the others, in reading order', () => {
  const items = ['a', 'b', 'we build', 'c', 'd', 'e', 'f', 'job applicants'].map((text, index) => item(`A-${index}`, text));
  const all = result('HIGH-RISK', { triggers: [{ phrase: 'job applicants', provision: 'Annex III point 4(a)' }], understood: [{ phrase: 'we build', fact: 'You build the AI' }] });
  const { single, rest } = splitItems(items, 'Base text', all, 4);
  assert.deepEqual(single.map(({ ref }) => ref), ['A-0', 'A-2', 'A-7']);
  assert.equal(rest.length, 5);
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
  assert.equal(tagOf(seen.items[1], high), 'Not checked');
  assert.equal(seen.story, 'one');

  const stuck = await findCauses({ base: 'Base text', items, ...sides, check: () => new Promise(() => {}), timeLimitMs: 5 });
  assert.ok(stuck.items.every(({ effect }) => effect === undefined));
  assert.equal(stuck.checks, 2);
  assert.match(headline({ story: stuck.story, items: stuck.items, rest: null }), /stopped before it could be traced to one item/);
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
  assert.equal(quoteOf('Nothing here.', ['hiring']), null);
  const long = quoteOf(`${'We plan the work for next year and '.repeat(8)}rank job applicants ${'with care and '.repeat(12)}`, ['job applicants'], 120);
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
      'Answer “We build it, or have it built, under our name”, and this work item alone comes out as Minimal risk, with 1 duty instead of 20.'],
    epic: ['On its own, this work item never mentions “hiring”. Its epic PLAT-33510 does.',
      'Answer “We build it, or have it built, under our name”, and this work item alone comes out as Minimal risk, with 1 duty instead of 20.'],
    comment: ['On its own, this work item never mentions “emotions”. A comment on it does.', 'Without the Teamwork Graph, this check would have said Minimal risk.'],
    together: ['It takes two linked items together: its epic PLAT-33510 says “hiring” and a comment on it says “we buy”.',
      'Answer “We use an AI built by someone else”, and this work item alone comes out as Minimal risk, with 1 duty instead of 8.'],
    any: ['Two linked items lead to this verdict, each on its own: its epic PLAT-33510 (“hiring”) and its goal “Hire faster in 2027” (“job applicants”).',
      'Without the Teamwork Graph, this check would have said Minimal risk.'],
    same: ['The verdict is High-risk with or without its 2 linked items. This work item says enough on its own.', null],
    many: ['On its own, this work item never mentions “hiring”. Its epic PLAT-33510 does.',
      'Answer “We build it, or have it built, under our name”, and this work item alone comes out as Minimal risk, with 1 duty instead of 20.'],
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

test('the law is quoted from the official text, one clause at a time', () => {
  assert.equal(lawOf('Annex III point 4(a)').text, 'AI systems intended to be used for the recruitment or selection of natural persons…');
  assert.equal(lawOf('Article 5(1)(f)').text, '…the use of AI systems to infer emotions of a natural person in the areas of workplace and education institutions…');
  assert.match(lawOf('Article 50(1)').text, /^Providers shall ensure that AI systems intended to interact directly with natural persons/);
  assert.match(lawOf('Article 5(1)(f)').url, /^https:\/\/eur-lex\.europa\.eu\//);
  assert.equal(lawOf('Article 53 (general-purpose AI model)'), null);
  assert.equal(lawOf(undefined), null);
});
