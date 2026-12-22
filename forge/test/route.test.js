// "Route through the AI Act": the model behind the map, on real answers of the engine (test/fixtures/route-*.json).
// Each verdict kind must take the route the engine took, and every quoted word must stand in the text it was read from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareRoutes, ORDER, routeOf, STATIONS } from '../src/frontend/features/route.js';

const read = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const FIRST = ['webcam', 'webcam-version', 'cv', 'cv-provider', 'exam', 'loan', 'product', 'exception', 'transparency', 'gpai', 'out-of-scope', 'social-score', 'minimal'];
const cases = { ...Object.fromEntries(FIRST.map((name) => [name, read(`route-${name}`)])), ...read('route-cases') };
const textOf = (item) => `${item.title}\n\n${item.description}`;
const route = (name) => routeOf(cases[name].result, { evidence: { text: textOf(cases[name]), hasLinkedWork: false }, answers: cases[name].answers });
const at = (shown, id) => shown.stations.find((station) => station.id === id);
const plain = (parts) => parts.map((part) => part.text).join('');
const strong = (parts) => parts.filter((part) => part.strong).map((part) => part.text);
const words = (shown, id) => at(shown, id).matches.flatMap((match) => match.words.map((word) => `${match.provision}: ${plain(word.parts)} [${strong(word.parts).join('|')}]`));

// name: [verdict, the stations, the duties, the words that decide it (null: no station decides)]
const EXPECTED = {
  webcam: ['POSSIBLY PROHIBITED', 'ai scope BANNED (product) use:Also matched notice:Also applies', '2 duties as deployer',
    ['Article 5(1)(f): how engaged, bored or stressed [bored]', 'Article 5(1)(f): that watches employees through their [employees]']],
  'webcam-provider': ['POSSIBLY PROHIBITED', 'ai scope BANNED (product) use:Also matched notice:On the deployer', '1 duty as provider',
    ['Article 5(1)(f): how engaged, bored or stressed [bored]', 'Article 5(1)(f): that watches employees through their [employees]']],
  // No trigger: the words come from what the engine says it understood.
  'social-score': ['POSSIBLY PROHIBITED', 'ai scope BANNED (product) (use) notice', '1 duty as deployer', ['Article 5(1)(c): Citizen score [Citizen score]']],
  'closest-example': ['POSSIBLY PROHIBITED', 'ai scope BANNED (product) (use) notice', '1 duty as deployer', []],
  'no-phrase': ['POSSIBLY PROHIBITED', 'ai scope BANNED (product) (use) notice', '1 duty as provider', []],
  'intimate-images': ['POSSIBLY PROHIBITED', 'ai scope BANNED (product) (use) notice:Also applies', '2 duties as provider', ['Article 5(1)(ba): Fake nudes [nudes]']],
  cv: ['HIGH-RISK', 'ai scope banned product USE exception:Ruled out notice', '8 duties as deployer', ['Annex III, point 4(a): and ranks job applicants so recruiters [job applicants]']],
  'cv-provider': ['HIGH-RISK', 'ai scope banned product USE exception:Ruled out notice', '20 duties as provider', ['Annex III, point 4(a): and ranks job applicants so recruiters [job applicants]']],
  loan: ['HIGH-RISK', 'ai scope banned product USE exception:Ruled out notice', '20 duties as provider', ['Annex III, point 5(b): scores the creditworthiness of people [creditworthiness]']],
  exam: ['HIGH-RISK', 'ai scope banned product USE exception:Not claimed notice', '8 duties as deployer', ['Annex III, point 3(d): Exam proctoring [proctoring]']],
  shoppers: ['HIGH-RISK', 'ai scope banned product USE exception:Not claimed notice:Also applies', '9 duties as deployer', ['Annex III, point 1(c): detect the emotions of shoppers [emotions]']],
  'interview-bot': ['HIGH-RISK', 'ai scope banned product USE exception:Ruled out notice:Also applies', '21 duties as provider', ['Annex III, point 4(a): and ranks job applicants [job applicants]']],
  product: ['HIGH-RISK', 'ai scope banned PRODUCT use notice', '19 duties as provider', ['Article 6(1): an AI safety component for lifts [safety component]']],
  'toy-assessed': ['HIGH-RISK', 'ai scope banned PRODUCT use notice:Also applies', '20 duties as provider', ['Article 6(1): a talking toy that listens [toy]']],
  'lift-and-hiring': ['HIGH-RISK', 'ai scope banned PRODUCT use:Also applies exception:Ruled out notice', '20 duties as provider', ['Article 6(1): an AI safety component for lifts [safety component]']],
  // Cars are in Section B of Annex I: high-risk, with the duties in the rules of their own sector.
  car: ['HIGH-RISK', 'ai scope banned PRODUCT use notice', 'No duties', ['Article 6(1): an AI safety component for cars [safety component]']],
  exception: ['NOT HIGH-RISK', 'ai scope banned product use:Matched EXCEPTION notice', '3 duties as provider', []],
  transparency: ['TRANSPARENCY', 'ai scope banned product use NOTICE', '2 duties as provider', ['Article 50(1): build a chatbot that answers [chatbot]']],
  'toy-not-assessed': ['TRANSPARENCY', 'ai scope banned product use NOTICE', '2 duties as provider', ['Article 50(1): build a talking toy that listens [talking toy]']],
  deepfake: ['TRANSPARENCY', 'ai scope banned product use NOTICE', '2 duties as deployer', ['Article 50(4): Deepfake [Deepfake]']],
  gpai: ['GPAI', 'ai scope banned product use notice MODEL', '2 duties as provider', ['Article 53(1): release a large language model that other [large language model]']],
  'model-for-hiring': ['GPAI', 'ai scope banned product use:Also applies notice MODEL', '21 duties as provider', ['Article 53(1): release a large language model that ranks [large language model]']],
  'out-of-scope': ['OUT OF SCOPE', 'ai SCOPE (banned) (product) (use) (notice)', 'No duties', []],
  'not-in-use': ['OUT OF SCOPE', 'ai SCOPE (banned) (product) (use) (notice)', 'No duties', []],
  'no-ai': ['OUT OF SCOPE', 'AI (scope) (banned) (product) (use) (notice)', 'No duties', []],
  minimal: ['MINIMAL', 'ai scope banned product use notice', '1 duty as deployer', null],
  'webcam-version': ['MINIMAL', 'ai scope banned product use notice', '1 duty as deployer', null],
  // Words that match, with a duty that falls on somebody else, do not change a minimal verdict.
  'chatbot-deployer': ['MINIMAL', 'ai scope banned product use notice:On the provider', '1 duty as deployer', null],
  'model-user': ['MINIMAL', 'ai scope banned product use notice model:On the provider', '1 duty as deployer', null],
};

/** The route on one line: DECIDES, (not reached), matched:Tag, and a plain id for a station that was passed. */
const drawn = (shown) => shown.stations.map(({ id, state, tag }) => ({ decides: id.toUpperCase(), skipped: `(${id})` })[state] ?? (tag ? `${id}:${tag}` : id)).join(' ');

for (const [name, [verdict, line, duties, quotes]] of Object.entries(EXPECTED)) {
  test(`${verdict.toLowerCase()}, ${name}: the route the engine took`, () => {
    const shown = route(name);
    assert.equal(shown.key, verdict);
    assert.equal(drawn(shown), line);
    assert.equal(shown.end.duties.join(' '), duties);
    assert.equal(shown.start, shown.stations[shown.decidedAt]?.id ?? 'end', 'the card that is open first');
    if (quotes) assert.deepEqual(words(shown, shown.start), quotes);
    // The line is calm up to the deciding station and has the verdict's colour from there; an Annex III use that
    // Article 6(3) lifts is high-risk only on the way to the exception.
    const calm = shown.stations.slice(0, Math.max(0, shown.decidedAt)).map(({ id }) => (verdict === 'NOT HIGH-RISK' && id === 'use' ? 'high-risk' : 'calm'));
    assert.deepEqual(shown.track, [...calm, ...shown.stations.slice(calm.length).map(() => 'verdict')]);
  });
}

test('the station that decides is one the engine gives as its legal basis', () => {
  for (const [name, item] of Object.entries(cases)) {
    const shown = routeOf(item.result);
    if (!item.result.verdict || shown.decidedAt < 0) continue;
    const cited = { ai: 'Article 3(1)', scope: 'Article 2', banned: 'Article 5(1)', product: 'Article 6(1)', use: 'Annex III', exception: 'Article 6(3)', notice: 'Article 50', model: 'Article 53' }[shown.start];
    assert.ok(item.result.verdict.legal_basis.some((basis) => basis.startsWith(cited)), `${name}: ${cited} in ${item.result.verdict.legal_basis}`);
  }
});

test('every quote is literally in the text, and every match the engine reports stands at a station', () => {
  let quotes = 0;
  let triggers = 0;
  for (const [name, item] of Object.entries(cases)) {
    const shown = route(name);
    const seen = [];
    for (const { matches } of shown.stations) {
      for (const match of matches) {
        assert.ok(match.law?.text, `${name}: ${match.provision} has the words of the law`);
        for (const word of match.words) {
          quotes += 1;
          assert.ok(textOf(item).includes(plain(word.parts)), `${name}: “${plain(word.parts)}”`);
          assert.equal(strong(word.parts).length, 1, `${name}: one phrase in bold in “${plain(word.parts)}”`);
          assert.equal(word.place, 'text');
          seen.push(`${match.provision} ${plain(word.parts)}`);
        }
      }
    }
    for (const { provision, quote } of item.result.verdict?.triggers ?? []) {
      triggers += 1;
      const label = provision.replace('Annex III point', 'Annex III, point').replace(/ (?:and Annex I|\(general-purpose AI model\))$/, '').replace(/^Article 53$/, 'Article 53(1)');
      assert.ok(seen.includes(`${label} ${quote}`), `${name}: ${label} “${quote}” is on the map: ${seen}`);
    }
  }
  assert.ok(quotes >= 40 && triggers >= 25, `${quotes} quotes and ${triggers} triggers were checked`);
});

test('exam proctoring has no trigger: its words come from what the engine understood', () => {
  assert.deepEqual(cases.exam.result.verdict.triggers, []);
  const shown = route('exam');
  const [match] = at(shown, 'use').matches;
  assert.equal(match.provision, 'Annex III, point 3(d)');
  assert.ok(match.words.length, 'the words the engine understood are shown');
  assert.match(match.law.text, /prohibited behaviour of students during tests/);
});

test('where nothing can be quoted, no quote is shown', () => {
  const result = structuredClone(cases.cv.result);
  result.verdict.triggers = [];
  result.system.understood = [];
  const [match] = at(routeOf(result, { evidence: { text: 'Something else' } }), 'use').matches;
  assert.deepEqual(match.words, []);
  assert.match(match.law.text, /recruitment or selection of natural persons/);
  // A phrase the engine matched by similarity is not in the text, so it is not a quote either.
  result.system.understood = [{ fact: 'Annex III 4(a)', phrase: 'similar to "screening candidates"' }];
  assert.deepEqual(at(routeOf(result), 'use').matches[0].words, []);
});

test('a use that the person added is called their answer, never a match in the text', () => {
  const minimal = cases.minimal.result;
  const chosen = (verdict, points, answers) => routeOf(
    { ...minimal, verdict: { ...minimal.verdict, triggers: [], ...verdict }, system: { ...minimal.system, annex_iii_points: points.map((code) => ({ point_code: code })) } },
    { evidence: { text: textOf(cases.minimal) }, answers },
  );
  const listed = chosen({ label: 'HIGH-RISK', legal_basis: ['Annex III, point 4(b)'] }, ['4(b)'], { annex_iii_points: ['4(b)'] });
  assert.equal(at(listed, 'use').says, 'Your answer matches a use on the high-risk list. That decides the verdict.');
  const banned = chosen({ label: 'PROHIBITED', legal_basis: ['Article 5', 'Article 5(1)(f)'] }, ['1(c)'], { annex_iii_points: ['1(c)'], possible_prohibited_practices: ['emotion_workplace_or_school'] });
  assert.match(at(banned, 'banned').says, /^Your answer matches a practice that the AI Act bans\./);
  assert.deepEqual([at(banned, 'banned').answers, banned.words], [['You chose the practice: Article 5(1)(f)'], 'Your answer']);
  const product = chosen({ label: 'HIGH-RISK', plain_label: 'Potential high-risk product AI — Article 6(1) and Annex I', legal_basis: ['Article 6(1), (1a)-(1c); Annex I'] }, [],
    { annex_i_product: true, annex_i_failure_endangers_safety: true });
  assert.equal(at(product, 'product').says, 'On your answer it is a safety part of a product that an outside body has to assess. That makes the AI in it high-risk.');
});

test('a text matched by its meaning shows the engine’s closest example, and never as a quote', () => {
  const closest = at(route('closest-example'), 'banned').matches;
  assert.deepEqual(closest.map(({ provision, words: found, example }) => [provision, found, example]),
    [['Article 5(1)(d)', [], 'flags teenagers as future offenders from their family background alone']]);
  const nothing = at(route('no-phrase'), 'banned').matches;
  assert.deepEqual(nothing.map(({ provision, words: found, example }) => [provision, found, example]), [['Article 5(1)(b)', [], null]]);
  for (const name of ['closest-example', 'no-phrase']) {
    assert.equal(route(name).words, null, 'no words travel');
    assert.ok(at(route(name), 'banned').matches[0].law.text, 'the law is there all the same');
  }
  // Words that were found need no example.
  for (const { matches } of route('cv').stations) for (const match of matches) assert.equal(match.example, null);
});

test('a ban without a named practice still shows the law, and never a high-risk exception', () => {
  const { result } = structuredClone(cases.cv);
  Object.assign(result.verdict, { label: 'PROHIBITED', plain_label: 'Potentially prohibited practice', legal_basis: ['Article 5(1)'], triggers: [] });
  const shown = routeOf(result);
  assert.equal(drawn(shown), 'ai scope BANNED (product) use:Also matched notice');
  assert.deepEqual(at(shown, 'banned').matches, []);
  assert.equal(at(shown, 'banned').quote.text, 'The following AI practices shall be prohibited:');
});

test('words from linked work say where they were read, with the kind of work they stand in', () => {
  const { text, linkedText, result } = read('route-linked-work');
  const shown = routeOf(result, { evidence: { text, linkedText, hasLinkedWork: true } });
  assert.equal(shown.start, 'banned');
  const found = at(shown, 'banned').matches[0].words;
  assert.ok(found.length);
  for (const word of found) {
    assert.deepEqual([word.place, word.linked], ['graph', 'Teamwork Graph: Comments']);
    assert.ok(linkedText.includes(plain(word.parts)) && !text.includes(plain(word.parts)));
  }
  // The graph did not have the comment yet, so Jira was asked.
  assert.equal(at(routeOf(result, { evidence: { text, linkedText, fromJira: true } }), 'banned').matches[0].words[0].linked, 'Jira: Comments');
  // The same words in both texts, or no text to compare with: we do not claim a place.
  assert.equal(at(routeOf(result, { evidence: { text: `${text} ${linkedText}`, linkedText, hasLinkedWork: true } }), 'banned').matches[0].words[0].place, null);
});

test('the card quotes the whole sentence, and one sentence only once when two conditions are met in it', () => {
  const quotes = (shown, id) => at(shown, id).matches.map((match) => match.said.map((parts) => plain(parts).replace(new RegExp(strong(parts).map((word) => `(?<!\\[)\\b${word}\\b`).join('|'), 'g'), '[$&]')));
  assert.deepEqual(quotes(route('webcam'), 'banned'), [['… buy a tool that watches [employees] through their webcam in calls and scores how engaged, [bored] or stressed they look, …']]);
  assert.deepEqual(quotes(route('cv'), 'use'), [['We buy a tool from a vendor that reads CVs and ranks [job applicants] so recruiters see the best candidates first']]);
  // The two conditions stand in two sentences: two quotes, as short as the engine cut them.
  const { title, result } = cases.webcam;
  const apart = `${title}\n\nIt shows how engaged, bored or stressed people look. We buy a tool that watches employees through their webcam.`;
  assert.deepEqual(quotes(routeOf(result, { evidence: { text: apart, hasLinkedWork: false } }), 'banned'), [['how engaged, [bored] or stressed', 'that watches [employees] through their']]);
  // Without the text there is only the engine's own quote.
  assert.deepEqual(quotes(routeOf(cases.cv.result), 'use'), [['and ranks [job applicants] so recruiters']]);
});

test('a version has no text of its own here: the engine’s quotes stay, without a claim about their place in linked work', () => {
  const shown = routeOf(cases.webcam.result);
  assert.equal(plain(at(shown, 'banned').matches[0].words[0].parts), 'how engaged, bored or stressed');
  assert.notEqual(at(shown, 'banned').matches[0].words[0].place, 'graph');
});

test('an open question stops the line at its station, with the question in full', () => {
  const toy = route('open-question');
  assert.equal(toy.key, 'QUESTION');
  assert.equal(toy.line, null);
  assert.equal(toy.start, 'product');
  assert.equal(at(toy, 'product').says, cases['open-question'].result.question.question);
  assert.deepEqual(toy.track, ['calm', 'calm', 'calm', 'open', 'open', 'open']);
  assert.deepEqual(toy.stations.slice(4).map(({ state }) => state), ['skipped', 'skipped']);
  assert.equal(toy.end.name, 'Needs an answer');
  const exception = route('exception-question');
  assert.equal(drawn(exception), 'ai scope banned product use:Matched exception:Open question (notice)');
  assert.deepEqual(at(exception, 'exception').answers, ['It only prepares the assessment', 'No significant risk to people', 'No real influence on the decision']);
  // Every question the engine can ask has a station; one we do not know goes where the Act asks who and what.
  const { result } = structuredClone(cases['open-question']);
  for (const [id, station] of [['ai_system', 'ai'], ['real_system', 'scope'], ['scope_exclusion', 'scope'], ['role', 'scope'], ['annex_iii_area', 'use'], ['something_new', 'scope']]) {
    result.question.id = id;
    assert.equal(routeOf(result).start, station, id);
  }
});

test('nothing is drawn without a verdict or a question', () => {
  for (const result of [null, undefined, {}, { status: 'invalid' }, { status: 'needs_input' }, { status: 'classified', verdict: { label: 'SOMETHING NEW' } }]) {
    assert.equal(routeOf(result), null);
  }
  // A verdict with nothing else is still a complete route.
  const bare = routeOf({ status: 'classified', verdict: { label: 'MINIMAL' } });
  assert.deepEqual([bare.start, bare.end.duties, bare.end.facts], ['end', ['No duties'], []]);
});

test('a passed station says what ActPath found, never that the law does not apply', () => {
  for (const name of Object.keys(cases)) {
    for (const { says, state, id, quote } of route(name).stations) {
      assert.match(says, /^[A-Z].*[.?]$/, `${name}: ${says}`);
      assert.doesNotMatch(says, /does not apply|not applicable|compliant|guarantee|certified|illegal|legal advice|[—!]/i, `${name}: ${says}`);
      if (state !== 'passed') continue;
      assert.match(says, /^(ActPath found nothing in the text|On your answer|No\. |Perhaps\. )/, `${name} ${id}`);
      if (id !== 'exception') assert.ok(quote.text && quote.url, `${name} ${id}: the law it was checked against`);
    }
  }
});

test('Article 50(4) is quoted by what is published: a deep fake, or a text on public matters', () => {
  // The engine names "public interest text" for both.
  const shown = (phrase) => routeOf({ status: 'classified', verdict: { label: 'TRANSPARENCY', triggers: [] }, duty_ids: ['deepfake_disclosure'], duty_count: 1,
    system: { role: 'deployer', understood: [{ fact: 'generates synthetic content', phrase }, { fact: 'public interest text', phrase }] } }).stations.find(({ id }) => id === 'notice').matches[0];
  const text = shown('AI writes');
  assert.equal(text.provision, 'Article 50(4)');
  assert.match(text.law.text, /^Deployers of an AI system that generates or manipulates text which is published .* shall disclose that the text has been artificially generated or manipulated/);
  assert.equal(text.law.label, 'Article 50(4)');
  for (const phrase of ['deepfake', 'generates synthetic video']) assert.match(shown(phrase).law.text, /constituting a deep fake/);
});

test('the words that travel are the ones that decide, or your answers, or what the text is about', () => {
  const EXPECT = {
    webcam: '“bored” + “employees”', 'social-score': '“Citizen score”', cv: '“job applicants”', loan: '“creditworthiness”', exam: '“proctoring”', product: '“safety component”',
    exception: 'Your answers', transparency: '“chatbot”', gpai: '“large language model”', 'out-of-scope': 'Your answer', minimal: '“spam”',
    // Nothing stops these: the words of the use travel to the end, never the words that say who you are ("we use").
    'webcam-version': '“analytics”', 'chatbot-deployer': '“chatbot”', 'model-user': '“gpt-4”',
    'open-question': null,
  };
  for (const [name, carried] of Object.entries(EXPECT)) assert.equal(route(name).words, carried, name);
  // A long phrase is cut at a word, and a second one only comes along when there is room.
  const { result } = structuredClone(cases.webcam);
  const [first, second] = [{ phrase: 'watches how engaged, bored or stressed every employee looks', provision: 'Article 5(1)(f)' }, { phrase: 'bored', provision: 'Annex III point 1(c)' }];
  result.verdict.triggers = [{ ...first, quote: first.phrase }, { ...second, quote: 'bored' }];
  assert.equal(routeOf(result).words, '“watches how engaged, bored or…”');
  assert.equal(routeOf({ status: 'classified', verdict: { label: 'MINIMAL' } }).words, null);
});

test('the end of the line says what the verdict asks for', () => {
  const cv = route('cv').end;
  assert.equal(cv.says, 'Can ship once 8 duties are met.');
  assert.deepEqual([cv.list.length, cv.more], [3, 5]);
  const minimal = route('minimal').end;
  assert.equal(minimal.says, 'No station stopped the route. Can ship, only general duties apply.');
  assert.equal(minimal.quote.label, 'Article 4(1)');
  assert.ok(minimal.facts.every(({ phrase }) => textOf(cases.minimal).toLowerCase().includes(phrase.toLowerCase())));
  assert.equal(route('car').end.says, 'High-risk, under the approval rules of its own sector.');
  // Facts in the engine's short form are written out, and a phrase that runs over two lines is no quote.
  assert.deepEqual(route('model-user').end.facts.map(({ phrase, fact }) => `${phrase} > ${fact}`), ['we use > You use an AI built by someone else', 'gpt-4 > You use a general-purpose AI model', 'draft emails > Email writing and replies']);
  for (const [name, { result }] of Object.entries(cases)) {
    if (result.verdict) assert.equal(parseInt(route(name).end.duties[0], 10) || 0, result.duty_count, name);
  }
});

test('two routes are compared in plain words', () => {
  const written = route('webcam');
  assert.equal(compareRoutes(written, routeOf(cases['webcam-version'].result)), 'As written, “Banned use?” decides. In this version no station stops it.');
  // Seven stations between them: the names are the short ones of the map.
  assert.equal(compareRoutes(written, route('cv')), 'As written, “Banned?” decides. In this version “High-risk?” decides.');
  assert.equal(compareRoutes(route('cv'), route('loan')), 'Both are decided at “High-risk?”, so the route does not change.');
  assert.equal(compareRoutes(route('minimal'), route('chatbot-deployer')), 'No station stops either route.');
  assert.equal(compareRoutes(route('product'), route('open-question')), 'As written, “Product safety?” decides. This version has an open question at “Product safety?”.');
});

test('the stations follow the order of the Act', () => {
  assert.deepEqual(ORDER.map((id) => STATIONS[id].ref), ['Art. 3(1)', 'Art. 2', 'Art. 5', 'Art. 6(1)', 'Annex III', 'Art. 6(3)', 'Art. 50', 'Art. 53']);
  for (const name of Object.keys(cases)) {
    const ids = route(name).stations.map(({ id }) => id);
    assert.deepEqual(ids, ORDER.filter((id) => ids.includes(id)), name);
  }
});
