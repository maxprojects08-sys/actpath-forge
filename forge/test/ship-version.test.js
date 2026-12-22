// "Find a version you can ship": the rewriting, the plan, the ranking and the quotes. The engine's answers are recorded
// (fixtures/ship-version-*.json); test/ship-version-library.live.test.js runs the whole library on the live engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRAPH_CONTEXT_HEADING } from '../src/frontend/components/model.js';
import { mentionsAiSystem } from '../src/screening.js';
import { ARTICLE_2_8, BELIEFS } from '../src/shipversion/beliefs.js';
import { versionCommentAdf } from '../src/shipversion/comment.js';
import { COVERS, EXCEPTION_TEST, decidingProvisions, provisionText } from '../src/shipversion/law.js';
import { REDESIGNS } from '../src/shipversion/redesigns.js';
import { oldDesign, rewrite, sentences, sentencesWith } from '../src/shipversion/rewrite.js';
import { planChanges } from '../src/shipversion/plan.js';
import { findVersions, isBetter, splitContext, wordingFor } from '../src/shipversion/search.js';

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const [webcam, cvRanking, hiring] = ['webcam', 'cv-ranking', 'hiring'].map((name) => json(`./fixtures/ship-version-${name}.json`));

/** The engine as recorded. A request nobody recorded is a mistake in the search, so it fails loudly. */
const engine = (recorded, asked = []) => async (request) => {
  asked.push(request);
  const found = recorded.answers.find((one) => JSON.stringify(one.request) === JSON.stringify(request));
  assert.ok(found, `not recorded: ${JSON.stringify(request)}`);
  return structuredClone(found.result);
};
const search = (recorded, extra = {}) => findVersions({
  title: recorded.title, description: recorded.request.description, result: recorded.result, request: recorded.request, run: engine(recorded), ...extra,
});
const verdict = (label, count = 1, more = {}) => ({ status: 'classified', system: { role: 'deployer', understood: [], annex_iii_points: [] }, verdict: { label, plain_label: label, triggers: [] }, duties: [], duty_ids: [], duty_count: count, ...more });

test('sentences keep every character, and know lists, abbreviations and line breaks', () => {
  const text = 'Goal\nWe use AI, e.g. for calls. It rates agents!\n\n- One item\n- Another item. With two sentences.\n';
  const pieces = sentences(text);
  assert.equal(pieces.map((piece) => piece.text + piece.gap).join(''), text);
  assert.deepEqual(pieces.map((piece) => piece.text), ['Goal', 'We use AI, e.g. for calls.', 'It rates agents!', '- One item', '- Another item.', 'With two sentences.']);
  assert.deepEqual(sentences(''), []);
  // A quote is looked up by its phrase only, whatever the spaces and the case are.
  assert.deepEqual([...sentencesWith(pieces, text, [{ quote: 'calls. It rates agents', phrase: 'RATES  agents' }])], [2]);
  assert.deepEqual([...sentencesWith(pieces, text, [{ phrase: 'not there' }, {}])], []);
});

test('the new sentence takes the place of the first one that goes, in its list, and an empty heading goes too', () => {
  const pieces = sentences('Goal\nHelp the team.\n\nScope\n- We buy a tool.\n- It flags noise.\n\nHow it works\n- The model listens.\n\nRollout\n- Launch in May.');
  const { text, parts } = rewrite(pieces, new Set([3, 4, 6]), { wording: 'We buy an AI tool that counts calls.', name: 'Unused' });
  assert.equal(text, 'Goal\nHelp the team.\n\nScope\n- We buy an AI tool that counts calls.\n\nRollout\n- Launch in May.');
  assert.deepEqual(parts.filter(({ kind }) => kind === 'removed').map((part) => part.text), ['- We buy a tool.', '- It flags noise.', 'How it works', '- The model listens.']);
});

test('a title that names the old function is replaced by a neutral one, any other title stays', () => {
  const pieces = [{ text: 'Mood radar', gap: '\n\n' }, { text: 'We buy a mood tool.', gap: ' ' }, { text: 'It runs in Oslo.', gap: '' }];
  const change = { wording: 'We buy an AI tool that counts calls.', name: 'Call count', hasTitle: true };
  assert.equal(rewrite(pieces, new Set([0, 1]), change).text, 'Call count\n\nWe buy an AI tool that counts calls. It runs in Oslo.');
  assert.equal(rewrite(pieces, new Set([1]), change).text, 'Mood radar\n\nWe buy an AI tool that counts calls. It runs in Oslo.');
  // Only the title said it: the new sentence still has to say what the system does now.
  assert.equal(rewrite([pieces[0]], new Set([0]), change).text, 'Call count\n\nWe buy an AI tool that counts calls.');
});

test('every sentence about the old system goes, also one the engine did not react to; the rest stays', () => {
  const pieces = sentences('As a team lead I want to know how my team performs. We use a vendor’s AI that rates each agent. The score feeds into the review. It runs in Frankfurt. It keeps a list. Calls are deleted after 30 days.');
  const gone = oldDesign(pieces, new Set([1]));
  assert.deepEqual(pieces.filter((_, index) => !gone.has(index)).map((piece) => piece.text), ['It runs in Frankfurt.', 'Calls are deleted after 30 days.']);
  // A line can describe the old use in any words, so only what is clearly about something else stays.
  const stays = (line) => !oldDesign([{ text: line, gap: '' }], new Set()).has(0);
  for (const line of ['- Works in Chrome and Firefox.', 'Launch is in May.', 'Oslo pays for the pilot.', 'Data is stored in the EU region.', 'Deadline: 3 March', 'It costs €900 a month.']) assert.equal(stays(line), true, line);
  for (const line of ['Below 500 we say no.', 'The lowest 30 go home first.', 'Team leads see how each person is doing.', 'The ten best are invited in May.', 'Customers under the limit pay for it.', 'We may drop the slowest five.']) assert.equal(stays(line), false, line);
  // A title goes when it names what the system does to people, not because it holds the word "assistant".
  const titled = (title) => oldDesign([{ text: title, gap: '\n\n' }], new Set(), true).has(0);
  assert.equal(titled('Call quality scoring'), true);
  assert.equal(titled('Checkout assistant'), false);
});

test('the words of the law on screen are in the law, letter by letter', () => {
  for (const [provision, words] of Object.entries(COVERS)) assert.ok(provisionText(provision).text.includes(words), `${provision}: ${words}`);
  assert.ok(provisionText('Article 6(3)').text.includes(EXCEPTION_TEST));
  assert.match(provisionText('Article 6(3)').text, /does not pose a significant risk of harm/);
  for (const { id, leavesOut } of REDESIGNS) {
    for (const [provision, words] of Object.entries(leavesOut ?? {})) assert.ok(provisionText(provision).text.includes(words), `${id}: ${provision}`);
  }
  const node = json('../../data/ai_act.json').nodes.find(({ id }) => id === 'text_art_2_par_8');
  assert.ok(node.verbatim_text.includes(ARTICLE_2_8.words));
  assert.equal(node.source_url, ARTICLE_2_8.url);
  // The two exceptions the reasons quote.
  assert.ok(provisionText('Article 5(1)(f)').text.includes('medical or safety reasons'));
  assert.ok(Object.keys(COVERS).filter((one) => one.startsWith('Article 5(1)')).every((one) => /\bthe use\b/.test(provisionText(one).text)));
});

test('the library: every provision has a real redesign, and no entry claims too much', () => {
  assert.equal(new Set(REDESIGNS.map(({ id }) => id)).size, REDESIGNS.length);
  for (const provision of Object.keys(COVERS)) assert.ok(REDESIGNS.some((entry) => entry.answers.includes(provision) && !entry.task), provision);
  for (const entry of REDESIGNS) {
    const said = [entry.title, entry.name, entry.does, entry.also, entry.givesUp, entry.because].filter(Boolean).join(' | ');
    assert.doesNotMatch(said, /compliant|guarantee|certified|illegal|legal advice|[!—]|\bticket\b|\bissue\b/i, entry.id);
    assert.ok(entry.title.length <= 60 && entry.name.length <= 40, entry.id);
    assert.doesNotMatch(entry.does, /\b(?:not|never|no)\b|[.]$/, `${entry.id} says what the system does, never what it does not do`);
    // The panel only checks text that sounds like an AI system, so the new wording must.
    for (const role of ['provider', 'deployer']) assert.ok(mentionsAiSystem(wordingFor(entry, role)), entry.id);
    for (const provision of entry.answers) assert.ok(provisionText(provision), `${entry.id}: ${provision}`);
  }
});

test('the plan: nothing to do for a design that can ship, for an open question or without a deciding provision', () => {
  assert.equal(planChanges(webcam.result, webcam.request.description).count, 10);
  assert.equal(planChanges(cvRanking.result, cvRanking.request.description).count, 9);
  for (const result of [verdict('MINIMAL'), verdict('TRANSPARENCY', 2), verdict('GPAI', 5), verdict('HIGH-RISK', 8), { status: 'needs_input', question: {} }, null]) assert.equal(planChanges(result, 'text').count, 0);
  assert.deepEqual(decidingProvisions(cvRanking.result), ['Annex III point 4(a)']);
  // A ban comes before the high-risk use the same function also falls under.
  assert.equal(planChanges(webcam.result, webcam.request.description).main, 'Article 5(1)(f)');
  // Consent can matter for manipulation, so the search does not pretend to know that it does not help.
  const manipulation = verdict('PROHIBITED', 1);
  manipulation.verdict.triggers = [{ provision: 'Article 5(1)(a)', phrase: 'subliminal', quote: 'subliminal' }];
  assert.ok(!planChanges(manipulation, 'subliminal').beliefs.some(({ id }) => id === 'ask-for-consent'));
});

test('better is a verdict closer to shipping, or the same verdict with fewer duties, but a banned design stays banned', () => {
  assert.equal(isBetter(verdict('PROHIBITED', 2), verdict('PROHIBITED', 1)), false);
  assert.equal(isBetter(verdict('PROHIBITED', 1), verdict('HIGH-RISK', 8)), true);
  assert.equal(isBetter(verdict('HIGH-RISK', 20), verdict('HIGH-RISK', 8)), true);
  assert.equal(isBetter(verdict('HIGH-RISK', 8), verdict('HIGH-RISK', 8)), false);
  assert.equal(isBetter(verdict('HIGH-RISK', 8), { status: 'needs_input' }), false);
});

test('the webcam: ten changes tried, the meeting is measured instead of the person, a person in the loop does not help', async () => {
  const found = await search(webcam);
  assert.equal(found.status, 'found');
  assert.equal(found.tried, 10);
  assert.equal(found.versions.length, 5);
  const [first] = found.versions;
  assert.equal(first.title, 'Measure the meeting, not the person');
  assert.equal(first.result.verdict.label, 'MINIMAL');
  assert.equal(first.text, 'Call length report\n\nWe buy an AI tool that shows each team how long its calls last and how many run over time.');
  assert.deepEqual(first.duties.gone.map(({ id }) => id), ['emotion_biometric_notice']);
  assert.equal(first.law.provision, 'Article 5(1)(f)');
  // The diff and the text that was checked can never differ.
  assert.ok(first.parts.filter(({ kind }) => kind === 'added').every((part) => first.text.includes(part.text)));
  assert.ok(first.parts.filter(({ kind }) => kind === 'removed').every((part) => webcam.request.description.includes(part.text) && !first.text.includes(part.text)));
  assert.deepEqual(found.noHelp.map(({ id }) => id), ['person-in-the-loop', 'ask-for-consent', 'start-with-a-pilot', 'tell-people', 'build-it']);
  assert.ok(found.noHelp.every(({ result }) => result.verdict.label === 'PROHIBITED'));
});

test('the CV ranking: best verdict first, then the fewest duties; the exception is asked inside its Annex III use', async () => {
  const asked = [];
  const found = await search(cvRanking, { run: engine(cvRanking, asked) });
  assert.deepEqual(found.versions.map(({ id }) => id), ['check-the-advert', 'help-new-hires', 'tidy-the-cvs', 'book-the-interviews']);
  assert.deepEqual(found.versions.map(({ duties }) => [duties.before, duties.after]), [[8, 1], [8, 1], [8, 3], [8, 3]]);
  const exception = asked.find(({ answers }) => answers?.exception_task_codes?.includes('narrow_procedural'));
  assert.deepEqual(exception.annex_iii_points, ['4(a)']);
  assert.equal(exception.answers.profiles_natural_persons, false);
  assert.equal(found.versions[2].law.provision, 'Article 6(3)');
  const build = found.noHelp.find(({ id }) => id === 'build-it');
  assert.equal(build.result.duty_count, 20);
  assert.match(build.because, /20 duties instead of 8/);
});

test('a builder can also buy: the author’s own sentence says so, and fewer duties are left', async () => {
  const found = await search(hiring);
  const buy = found.versions.find(({ id }) => id === 'buy-it');
  assert.match(buy.text, /We buy an AI that ranks job applicants for our HR team/);
  assert.deepEqual([buy.duties.before, buy.duties.after], [20, 9]);
  assert.match(buy.because, /Article 25\(1\)/);
  // The HR sentence is about the old decision; it stays only where people are still chosen.
  const has = (id) => found.versions.find((one) => one.id === id).text.includes('HR makes the final decision');
  assert.deepEqual(['check-the-advert', 'help-new-hires', 'tidy-the-cvs'].map(has), [false, false, true]);
});

test('only one version is worked out again when it is saved', async () => {
  const asked = [];
  const found = await search(webcam, { only: 'ask-how-it-went', run: engine(webcam, asked) });
  assert.deepEqual(found.versions.map(({ id }) => id), ['ask-how-it-went']);
  assert.equal(asked.length, 2);
  assert.deepEqual((await search(webcam, { only: 'made-up' })).versions, []);
});

test('answers about the old design are dropped, facts about the organisation stay', async () => {
  const asked = [];
  const request = { ...webcam.request, annex_iii_points: ['1(c)'], answers: { possible_prohibited_practices: ['emotion'], human_final_decision: true, deployer_is_public_body: true } };
  await findVersions({ title: webcam.title, description: request.description, result: webcam.result, request, run: async (one) => { asked.push(one); return verdict('MINIMAL'); } });
  const redesign = asked.find(({ description }) => description.startsWith('Call length report'));
  assert.deepEqual(redesign.answers, { deployer_is_public_body: true });
  assert.equal(redesign.annex_iii_points, undefined);
  // The changes people believe in leave the design as it is, so there everything that was answered still counts.
  const belief = asked.find(({ description }) => description.endsWith('A person checks every result and decides.'));
  assert.deepEqual([belief.answers.human_final_decision, belief.answers.possible_prohibited_practices, belief.annex_iii_points], [true, ['emotion'], ['1(c)']]);
});

/** A small engine for texts nobody recorded: it gives the verdict to every text that still holds one of the words. */
const wordEngine = (label, provision, words) => async ({ description }) => {
  const hit = words.find((word) => description.includes(word));
  return hit ? verdict(label, label === 'PROHIBITED' ? 2 : 20, { verdict: { label, plain_label: label, triggers: [{ provision, phrase: hit, quote: hit }] } }) : verdict('MINIMAL');
};
const judged = async (label, provision, description, title, words) => {
  const run = wordEngine(label, provision, words);
  const result = await run({ description });
  const asked = [];
  return { asked, found: await findVersions({ title, description, result, request: { description, role: 'deployer' }, run: (one) => { asked.push(one.description); return run(one); } }) };
};
const banned = (description, title = '', ...words) => judged('PROHIBITED', 'Article 5(1)(f)', description, title, words);

test('a sentence that brings the old verdict back goes as well, and the law runs again', async () => {
  const { found, asked } = await judged('HIGH-RISK', 'Annex III point 4(a)', 'Pulse\n\nWe buy a gadget for vacancies. The talent budget is EUR 900. Oslo pays for it.', 'Pulse', ['vacancies', 'talent']);
  assert.match(found.versions[0].text, /^Pulse\n\nWe buy an AI tool that [^]+ Oslo pays for it\.$/);
  assert.match(asked[0], /talent budget/);
  // The other redesigns start from the same cut, so the extra round is paid once.
  assert.ok(asked.slice(1).filter((text) => text.includes('AI tool that') && text.includes('talent')).length === 0);
});

test('under a ban nothing of the old description stays, also words the engine does not know; a neutral title does', async () => {
  const text = 'We buy a gadget for moods. Team leads see how each person is doing. Oslo pays for it.';
  const [version] = (await banned(`Pulse\n\n${text}`, 'Pulse', 'moods')).found.versions;
  assert.equal(version.text, 'Pulse\n\nWe buy an AI tool that shows each team how long its calls last and how many run over time.');
  assert.deepEqual(version.parts.filter(({ kind }) => kind === 'removed').map((part) => part.text), sentences(text).map((piece) => piece.text));
  const [renamed] = (await banned(`Wellbeing of agents\n\n${text}`, 'Wellbeing of agents', 'moods')).found.versions;
  assert.match(renamed.text, /^Call length report\n\n/);
});

test('a design nobody can save says so, and a banned text never comes back as a version', async () => {
  const { found } = await banned('We buy a gadget for moods.', '', 'moods', 'We');
  assert.equal(found.status, 'nothing');
  assert.deepEqual(found.versions, []);
  assert.ok(found.noBetter.length >= 3);
});

test('a ban the engine knows by its meaning, with no phrase to point to, gets versions as well', async () => {
  const similar = verdict('PROHIBITED', 2, { verdict: { label: 'PROHIBITED', plain_label: 'PROHIBITED', triggers: [], legal_basis: ['Article 5', 'Article 5(1)(f)', 'Article 5(1), point f'] } });
  similar.system.understood = [{ fact: 'You use the AI', phrase: 'We bought it' }, { fact: 'Article 5: emotion workplace or school', phrase: 'Similar to: emotion tracking of remote workers through their webcam' }];
  assert.deepEqual(decidingProvisions(similar), ['Article 5(1)(f)']);
  const description = 'Burnout detector\n\nWe bought it in Oslo. The camera tells us who is close to a burnout. A colleague looks after it.';
  const found = await findVersions({ title: 'Burnout detector', description, result: similar, request: { description, role: 'deployer' }, run: async () => verdict('MINIMAL') });
  assert.equal(found.status, 'found');
  // Nobody can say which sentence describes the old design, so none of them stays, whatever the engine says without it.
  for (const { text } of found.versions.filter(({ kind }) => kind === 'redesign')) assert.doesNotMatch(text, /burnout|Oslo|colleague/i);
});

test('deciding words in linked work are named, never rewritten', async () => {
  const description = `Meeting helper\n\nWe buy a gadget for calls.\n\n${GRAPH_CONTEXT_HEADING}\n- Parent epic: Read the moods of the sales team\n- Comments: Fine by me`;
  const { found, asked } = await banned(description, 'Meeting helper', 'moods');
  assert.deepEqual([found.status, found.source], ['linked', { label: 'Parent epic', quote: 'Read the moods of the sales team' }]);
  assert.equal(asked.length, 0);
  // Linked items read "title — text". A long one is cut to the words around the phrase, and never starts with that dash.
  const long = await banned(`We buy a gadget for calls.\n\n${GRAPH_CONTEXT_HEADING}\n- Related work items: Sales tools — We buy a gadget that reads moods, so that team leads know about them before the weekly meeting starts`, '', 'moods');
  assert.equal(long.found.source.quote, '…We buy a gadget that reads moods, so that team leads know about them…');
  // An old comment of ActPath can hold the words too. Then it is named, and the good description is left alone.
  const comment = await banned(`We buy a gadget for calls.\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: EU AI Act check (ActPath): PROHIBITED Because the text says "moods"`, '', 'moods');
  assert.deepEqual([comment.found.status, comment.found.source.label], ['linked', 'Comments']);
});

test('a change that leaves the design as it is is asked with the same linked work, a redesign without it', async () => {
  const linked = `\n\n${GRAPH_CONTEXT_HEADING}\n- Goals: Grow in Norway`;
  const { found, asked } = await banned(`We buy a gadget for moods.${linked}`, '', 'moods');
  const belief = asked.find((text) => text.includes('Everyone is asked for consent first.'));
  assert.equal(belief, `We buy a gadget for moods. Everyone is asked for consent first.${linked}`);
  assert.equal(asked[0], found.versions[0].text);
  assert.equal(asked.at(-1), `${found.versions[0].text}${linked}`);
  assert.deepEqual(found.linked, { status: 'clear' });
});

test('a verdict that came from an answer: the sentence that brings the system in goes, or else the whole description', async () => {
  const result = verdict('HIGH-RISK', 8, { system: { role: 'deployer', annex_iii_points: [{ point_code: '4(b)' }], understood: [{ fact: 'You use an AI built by someone else', phrase: 'We buy' }] } });
  const texts = async (description) => (await findVersions({ description, result, request: { description, role: 'deployer', annex_iii_points: ['4(b)'] }, run: async () => verdict('MINIMAL') })).versions.find(({ kind }) => kind === 'redesign').text;
  assert.match(await texts('We buy Falcon for the depot. Oslo pays for it.'), /^We buy an AI tool that .*\. Oslo pays for it\.$/);
  assert.match(await texts('Falcon for the depot. Oslo pays for it.'), /^We buy an AI tool that .*\. Oslo pays for it\.$/);
  assert.match(await texts('Oslo pays for Falcon.'), /^We buy an AI tool that [^.]*\.$/);
});

test('linked work that still describes the old design is pointed out, ActPath’s own comments are not', async () => {
  const own = 'We buy a gadget for moods.';
  const conflict = await banned(`${own}\n\n${GRAPH_CONTEXT_HEADING}\n- Goals: Know the moods of everybody`, '', 'moods');
  assert.deepEqual(conflict.found.linked.source, { label: 'Goals', quote: 'Know the moods of everybody' });
  const clear = await banned(`${own}\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: EU AI Act check (ActPath): PROHIBITED Because the text says "moods"`, '', 'moods');
  assert.equal(clear.found.linked, undefined);
  assert.equal(splitContext(`${own}\n\n${GRAPH_CONTEXT_HEADING}\n- Comments: EU AI Act check (ActPath): x\n- Goals: y`).linked, '- Goals: y');
});

test('checks that fail are counted, and only a search without any answer is an error', async () => {
  let calls = 0;
  const some = await findVersions({ title: webcam.title, description: webcam.request.description, result: webcam.result, request: webcam.request,
    run: async (request) => { calls += 1; if (calls % 3 === 0) throw new Error('HTTP 502'); return engine(webcam)(request); } });
  assert.equal(some.tried + some.failed, 10);
  assert.ok(some.failed >= 3 && some.versions.length >= 1);
  await assert.rejects(search(webcam, { run: async () => { throw new Error('HTTP 503'); } }), /503/);
  // Nothing new starts once the time is up.
  let time = 0;
  const late = await search(webcam, { budgetMs: 10, now: () => { time += 1; return time; } });
  assert.ok(late.failed > 0 && late.tried > 0);
});

test('the comment holds the new wording, both verdicts and links to the articles, and none of the old words', async () => {
  const found = await search(webcam);
  const comment = versionCommentAdf({ before: webcam.result, main: found.main, version: found.versions[0] });
  const words = [];
  const links = [];
  (function walk(node) { if (node.text) words.push(node.text); for (const mark of node.marks ?? []) if (mark.type === 'link') links.push(mark.attrs.href); (node.content ?? []).forEach(walk); }(comment));
  const said = words.join('');
  assert.ok(said.startsWith('EU AI Act check (ActPath): a version you can ship.'));
  assert.match(said, /Call length report.*how many run over time/);
  assert.match(said, /Before: Possibly prohibited, 2 duties \(Article 5\(1\)\(f\)\)/);
  assert.match(said, /After: Minimal risk, 1 duty \(Article 4\(1\)\)/);
  assert.match(said, /This is a proposal\. .* Legal information, not legal advice\.$/);
  assert.doesNotMatch(said, /webcam|bored|stressed|staff|engage/i);
  assert.ok(links.length === 2 && links.every((href) => href.startsWith('https://eur-lex.europa.eu/')));
  // What the screen warns about stands in the comment too, without the words that would bring the old verdict back.
  const warned = JSON.stringify(versionCommentAdf({ before: webcam.result, main: found.main, version: found.versions[0], linked: { status: 'conflict', source: { label: 'Related work items', quote: 'scores how bored staff look' } } }));
  assert.match(warned, /Linked work or another comment still describes the old design\. Edit that text too\./);
  assert.doesNotMatch(warned, /bored/);
  for (const linked of [undefined, { status: 'clear' }, { status: 'unknown' }]) assert.doesNotMatch(JSON.stringify(versionCommentAdf({ before: webcam.result, main: found.main, version: found.versions[0], linked })), /Linked work/);
  // A long description is not copied: only the new sentence is, and what happens to the rest is said.
  const long = { ...found.versions[0], text: `${found.versions[0].text}\n\n${'Stored in Oslo. '.repeat(120)}` };
  const short = JSON.stringify(versionCommentAdf({ before: webcam.result, main: found.main, version: long }));
  assert.ok(!short.includes('Stored in Oslo') && short.includes('They replace 2 sentences. The rest of the text stays as it is.'));
});

test('every reason names its article, and the beliefs are full sentences the engine reads', () => {
  for (const belief of BELIEFS) {
    assert.match(belief.adds, /^[A-Z].*\.$/);
    for (const [main, result] of [['Article 5(1)(f)', webcam.result], ['Annex III point 4(a)', cvRanking.result]]) {
      if (belief.offered(main, result)) assert.match(belief.because(main, result), /Article|Annex III|Testing in real world conditions/, belief.id);
    }
  }
});
