// The parts of the demo page (demo-page/) that need no browser. The page itself is tested by npm run test:demo-page.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { displayLabel, GRAPH_CONTEXT_HEADING, tidyQuote } from '../src/frontend/components/model.js';
import { aiSignal } from '../src/xray/terms.js';
import { BACKLOG } from '../demo-page/backlog.js';
import { newLetters } from '../demo-page/changes.js';
import { decidingWords, markedGroups, markedPieces } from '../demo-page/marks.js';
import { createHash as pageHash } from '../demo-page/stand-ins/node-crypto.js';
import { token } from '../demo-page/stand-ins/atlaskit-tokens.js';
import { changed, IDEAS, OWN, TICKETS } from '../demo-page/tickets.js';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const { on, answers } = JSON.parse(read('../demo-page/saved-answers.json'));
/** The text the app sends for a ticket, with its linked work as Teamwork Graph would add it. */
const sent = ({ summary, description, linked }) => `${summary}\n\n${description}${linked ? `\n\n${GRAPH_CONTEXT_HEADING}\n- Related work items: ${linked.summary} — ${linked.description}` : ''}`;
const savedAnswer = (ticket, given) => answers.find(({ request }) => request.description === sent(ticket)
  && (given ? request.role === given.role && !request.answers : !request.role))?.response;

test('marks the quoted words, and the phrase inside them more strongly', () => {
  const pieces = markedPieces('A tool that reads the emotions of our agents.', [{ quote: 'reads the emotions of our', phrase: 'emotions' }]);
  assert.deepEqual(pieces, [
    { text: 'A tool that ', level: 0 }, { text: 'reads the ', level: 1 }, { text: 'emotions', level: 2 }, { text: ' of our', level: 1 }, { text: ' agents.', level: 0 },
  ]);
  assert.deepEqual(markedGroups('A tool that reads the emotions of our agents.', [{ quote: 'reads the emotions of our', phrase: 'emotions' }]).map(({ marked }) => marked), [false, true, false]);
});

test('finds words whatever their case, spacing and special characters, and marks nothing that is not there', () => {
  const marked = (text, triggers) => markedPieces(text, triggers).filter(({ level }) => level).map((piece) => piece.text);
  assert.deepEqual(marked('Ranks (all) Job\n  Applicants?', [{ quote: 'ranks (all) job applicants', phrase: 'job applicants' }]), ['Ranks (all) ', 'Job\n  Applicants']);
  assert.deepEqual(marked('A chatbot for staff', [{ quote: 'title: a chatbot for', phrase: 'chatbot' }]), ['chatbot']);
  assert.deepEqual(marked('A chatbot for staff', [{ quote: 'job applicants', phrase: 'applicants' }, {}]), []);
  assert.deepEqual(markedPieces('', [{ quote: 'x' }]), []);
});

test('whatever is marked, the text stays the same', () => {
  for (const ticket of TICKETS) for (const { description } of [ticket, changed(ticket)]) for (const { response } of answers) {
    assert.equal(markedPieces(description, response.verdict?.triggers).map(({ text }) => text).join(''), description);
  }
});

test('shows which words of a changed ticket are new', () => {
  const added = (text, was) => markedPieces(text, [], newLetters(text, was)).filter((piece) => piece.added).map((piece) => piece.text);
  assert.deepEqual(added('It ranks our customers, weekly.', 'It ranks our agents, weekly.'), ['customers']);
  assert.deepEqual(added('It ranks agents and scores them.', 'It ranks agents.'), ['and scores them']);
  assert.deepEqual(added('It ranks agents.', 'It ranks agents and scores them.'), []);
  assert.deepEqual(added('One small new thing', 'One old thing'), ['small new']);
  assert.deepEqual(added('the red and the green sign', 'the blue and the yellow sign'), ['red and the green'], 'few old words between new ones belong to them');
  assert.deepEqual(added('It scores every card payment.', 'The model turns down risky loans.'), [], 'another text');
  assert.deepEqual([added('The first text', null), added('The same text', 'The same text')], [[], []]);
  const whole = TICKETS.filter((ticket) => !added((changed(ticket).linked ?? changed(ticket)).description, (ticket.linked ?? ticket).description).length);
  assert.deepEqual(whole.map(({ id }) => id), ['loan'], 'the change of every other example is a part of its text');
});

test('the words that decide are the phrase of the service with what belongs to it, as the ticket has them', () => {
  for (const [quote, phrase, words] of [
    ['agents sound stressed, so they', 'stressed', 'agents sound stressed'],
    ['that ranks job applicants for our', 'job applicants', 'ranks job applicants'],
    ['how each employee performs and', 'employee', 'how each employee performs'],
    ['commit a crime, from their', 'personality', 'personality'],
    ['of life insurance for each', 'insurance', 'life insurance'],
    [undefined, 'chatbot', 'chatbot'],
    ['reads the CVs', undefined, 'reads the CVs'],
  ]) assert.equal(decidingWords({ quote, phrase }), words);
  for (const { request, response } of answers) for (const { quote, phrase } of response.verdict?.triggers ?? []) {
    const words = decidingWords({ quote: tidyQuote({ quote, phrase }, true), phrase });
    assert.ok(words.toLowerCase().includes(phrase) && request.description.includes(words), `“${words}” from “${quote}”`);
  }
});

test('the page hashes text as Node does', () => {
  for (const length of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 70_001]) {
    const text = 'Añadir – 決定 '.repeat(Math.ceil(length / 12)).slice(0, length);
    assert.equal(pageHash('sha256').update(text).digest('hex'), createHash('sha256').update(text).digest('hex'), `${length} characters`);
  }
});

test('a design token becomes the CSS variable that Atlassian gives it', () => {
  assert.equal(token('color.text.subtle'), 'var(--ds-text-subtle)');
  assert.equal(token('color.background.accent.blue.subtler.[default]'), 'var(--ds-background-accent-blue-subtler)');
  assert.equal(token('space.100', '8px'), 'var(--ds-space-100, 8px)');
  assert.equal(token('elevation.surface.raised'), 'var(--ds-surface-raised)');
});

test('every example and every ready-made ticket has a saved answer, and it is the expected one', () => {
  assert.match(on, /^\d{4}-\d{2}-\d{2}$/);
  for (const version of [...TICKETS.flatMap((ticket) => [ticket, changed(ticket)]), ...IDEAS]) {
    const { label, provision, question, then, alone } = version.expect;
    const answer = savedAnswer(version);
    assert.ok(answer, `no saved answer for: ${version.description}`);
    if (question) assert.equal(answer.question.id, question);
    const { verdict } = then ? savedAnswer(version, then) : answer;
    assert.equal(displayLabel(verdict?.label, verdict?.plain_label), then?.label ?? label, version.description);
    if (provision ?? then?.provision) assert.ok(verdict.triggers.some((trigger) => trigger.provision === (provision ?? then.provision)), version.description);
    if (version.linked) assert.equal(savedAnswer({ ...version, linked: null }).verdict.label, alone, `${version.description} without its linked work`);
  }
});

test('every sign has a picture, and there is one for every use that the AI Act names', () => {
  const source = (file) => read(`../demo-page/${file}`);
  const drawn = new Set([...source('pictures.jsx').matchAll(/^ {2}(\w+): /gm)].map(([, name]) => name));
  assert.ok(drawn.size > 30, `found ${drawn.size} pictures`);
  const subjects = [...source('signs.jsx').matchAll(/\['((?:Article|Annex)[^']+)', '(\w+)'\]/g)].map(([, provision, picture]) => ({ provision, picture }));
  for (const { provision, picture } of subjects) assert.ok(drawn.has(picture), `${provision}: no picture "${picture}"`);
  const named = [...TICKETS.flatMap((ticket) => [ticket, changed(ticket)]), ...IDEAS].map(({ picture }) => picture);
  const inQuiz = [...source('quiz.jsx').matchAll(/\['(\w+)', '[A-Z]/g)].map(([, name]) => name);
  const onHome = [...source('home.jsx').matchAll(/\['(?:prohibited|high|transparency|minimal)', '(\w+)', '[A-Z]/g)].map(([, name]) => name);
  assert.deepEqual([inQuiz.length > 5, onHome.length], [true, 4]);
  for (const picture of [...named, ...inQuiz, ...onHome]) assert.ok(drawn.has(picture), `no picture "${picture}"`);
  const uses = [...'abcdefgh'].map((letter) => `Article 5(1)(${letter})`)
    .concat(Object.entries({ 1: 'abc', 2: '', 3: 'abcd', 4: 'ab', 5: 'abcd', 6: 'abcde', 7: 'abcd', 8: 'ab' }).flatMap(([point, letters]) => (letters ? [...letters].map((letter) => `Annex III point ${point}(${letter})`) : [`Annex III point ${point}`])));
  for (const use of uses) assert.ok(subjects.some(({ provision }) => use.startsWith(provision)), `no picture for ${use}`);
});

/** The words of the title stand in spans of their own, because they come in one after the other. */
const withoutSpans = (html) => html.replace(/<\/?span[^>]*>/g, '');
test('a link to the page has a picture, of the size and weight that Slack and others show large', () => {
  const page = read('../../index.html');
  const png = readFileSync(new URL('../demo-page/share.png', import.meta.url));
  assert.deepEqual([png.toString('latin1', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)], ['PNG', 1200, 630]);
  assert.ok(png.length < 200_000, `share.png has ${png.length} bytes`);
  const tags = Object.fromEntries([...page.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]+)">/g)].map(([, name, content]) => [name, content]));
  for (const name of ['og:image', 'twitter:image']) assert.equal(tags[name], `${tags['og:url']}demo/share.png`);
  assert.deepEqual([tags['og:image:width'], tags['og:image:height'], tags['twitter:card']], ['1200', '630', 'summary_large_image']);
  assert.ok(withoutSpans(page).includes(`${tags['og:title']}</h1>`) && page.includes(`<title>${tags['og:title']} | ActPath</title>`), 'the title of a shared link is the question on the page');
  assert.ok(existsSync(new URL('../../demo/share.png', import.meta.url)), 'run npm run build:demo-page');
});

test('the X-ray picks the work items of the example backlog that could involve AI, and no others', () => {
  assert.equal(new Set(BACKLOG.map(({ key }) => key)).size, BACKLOG.length);
  for (const { key, summary, description, expect } of BACKLOG) {
    assert.match(key, /^[A-Z]+-\d+$/);
    const signal = aiSignal(`${summary}\n\n${description}`);
    assert.equal(Boolean(signal), Boolean(expect), `${key} ${summary}`);
    if (expect && 'saysAi' in expect) assert.equal(signal.saysAi, expect.saysAi, `${key} ${summary}`);
  }
});

test('the built page has the current texts and lets nothing in from other addresses', () => {
  const page = read('../../index.html');
  const script = read('../../demo/app.js');
  // The first screen is in the page itself: the question, the box with its button, and what the answers can be.
  for (const text of ['legal in the EU?</h1>', 'id="own-words"', '>Check this ticket</button>', ...['Possibly prohibited', 'High-risk', 'Transparency duties', 'Minimal risk'].map((name) => `<h3>${name}</h3>`)]) {
    assert.ok(withoutSpans(page).includes(text), `run npm run build:demo-page: "${text}" is not in index.html`);
  }
  const has = (text) => assert.ok(script.includes(JSON.stringify(text).slice(1, -1)) || script.includes(text), `run npm run build:demo-page: "${text}" is not in demo/app.js`);
  for (const ticket of TICKETS) for (const { description, linked } of [ticket, changed(ticket)]) for (const text of [description, linked?.description]) if (text) has(text);
  for (const { description } of [...IDEAS, ...BACKLOG]) has(description);
  assert.ok(!page.includes(OWN.key));
  // The one script inside the page is allowed by its hash.
  const [inside, ...more] = [...page.matchAll(/<script>(.*?)<\/script>/gs)].map(([, code]) => code);
  assert.equal(more.length, 0);
  assert.ok(page.includes(`Content-Security-Policy" content="default-src 'none'; script-src 'self' 'sha256-${createHash('sha256').update(inside).digest('base64')}'; `));
  assert.deepEqual([...page.matchAll(/<(?:script|link|img)[^>]*(?:src|href)="([^"]+)"/g)].map(([, address]) => address).filter((address) => !address.startsWith('/')), []);
});

test('the page is drawn in the font that comes with it, not in one that a visitor may have installed', () => {
  const css = read('../../demo/app.css');
  const own = css.match(/@font-face\s*{[^}]*}/g).filter((face) => face.includes('Atlassian Sans'));
  // A second rule for some of the weights would win over this one, and the browser would go on to its system font.
  assert.equal(own.length, 1);
  assert.match(own[0], /url\("?\/demo\/[\w-]+\.woff2/);
  assert.ok(!own[0].includes('local('));
  const files = [...css.matchAll(/url\("?(\/demo\/[^")]+)/g), ...read('../../index.html').matchAll(/(?:href|src)="(\/demo\/[^"]+)"/g)].map(([, address]) => address);
  for (const file of files) assert.ok(existsSync(new URL(`../..${file}`, import.meta.url)), `${file} is not there`);
});

test('the open source packages and the typeface are named with their licences', () => {
  const licences = read('../../demo/THIRD-PARTY.txt');
  for (const name of [/^react [\d.]+ \(MIT\)$/m, /^react-dom [\d.]+ \(MIT\)$/m, /^@atlaskit\/button [\d.]+ \(Apache-2\.0\)$/m, /^Inter, the typeface of the page \(OFL-1\.1\)$/m]) assert.match(licences, name);
  for (const text of [/Permission is hereby granted, free of charge/, /Licensed under the Apache License, Version 2\.0/, /SIL OPEN FONT LICENSE Version 1\.1/i]) assert.match(licences, text);
});

test('nothing in the built page looks like a key or a password', () => {
  const secrets = /\b(?:sk-[\w-]{20,}|AKIA[A-Z\d]{16}|ATATT\w{20,}|gh[pousr]_\w{30,}|xox[abprs]-[\w-]{10,})|-----BEGIN [A-Z ]*PRIVATE KEY-----(?:\\n|\s)*[\w+/=]{40}/g;
  for (const file of ['../../index.html', '../../demo/app.js', '../../demo/app.css']) assert.deepEqual(read(file).match(secrets), null, file);
});
