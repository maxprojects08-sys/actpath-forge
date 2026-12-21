import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActPathError, buildRequest, commentAdf, dutyDates, forAgent, issueProperty, labelFor, parsePoints } from '../src/actpath.js';

const classified = {
  status: 'classified',
  system: { title: 'CV ranker', role: 'deployer', annex_iii_points: [{ point_code: '4(a)', title: 'Annex III point 4(a)' }], understood: [] },
  question: null,
  verdict: { label: 'HIGH-RISK', plain_label: 'Potential high-risk AI system', why: 'Matches Annex III.', legal_basis: ['Article 26'], verified: true },
  duties: [
    { id: 'ai_literacy', title: 'Help your staff understand the AI they use', summary: 's', article: 'Article 4(1)', eurlex_url: 'https://eur-lex.europa.eu/x#art_4', applies_from: '2025-02-02', in_force: true, verified: true },
    { id: 'deployer_human_oversight', title: 'Assign human oversight', summary: 's', article: 'Article 26(2)', eurlex_url: null, applies_from: '2027-12-02', in_force: false, verified: true },
  ],
  duty_count: 3,
  next_deadline: { date: '2027-12-02', days: 353, duty_count: 1 },
  candidate_uses: [],
  citations: [{ article: 'Article 4(1)', eurlex_url: 'https://eur-lex.europa.eu/x#art_4' }, { article: 'Article 26(2)', eurlex_url: null }],
  provenance: { graph_version: 'g1', as_of: '2026-12-14', verified_claims: 3, total_claims: 3 },
  disclaimer: 'Legal information, not legal advice.',
};

test('buildRequest keeps a clean description and role', () => {
  const request = buildRequest({ description: '  We rank job applicants  ', role: ' Deployer ' });
  assert.equal(request.description, '  We rank job applicants  ');
  assert.equal(request.role, 'deployer');
  assert.equal(request.answers, undefined);
});

test('buildRequest rejects an empty description and a bad role', () => {
  assert.throws(() => buildRequest({ description: '   ' }), ActPathError);
  assert.throws(() => buildRequest({ description: 'x', role: 'owner' }), /provider/);
});

test('buildRequest truncates long text to the API limits', () => {
  const request = buildRequest({ description: 'a'.repeat(12000), title: 't'.repeat(300) });
  assert.equal(request.description.length, 10000);
  assert.equal(request.title.length, 255);
});

test('buildRequest lifts role and Annex III points out of answersJson', () => {
  const request = buildRequest({
    description: 'x',
    answersJson: '{"role":"provider","annex_iii_points":["5(b)"],"human_final_decision":true}',
  });
  assert.equal(request.role, 'provider');
  assert.deepEqual(request.annex_iii_points, ['5(b)']);
  assert.deepEqual(request.answers, { human_final_decision: true });
});

test('explicit role and points win over answersJson', () => {
  const request = buildRequest({ description: 'x', role: 'deployer', annexIiiPoints: '4(a)', answersJson: '{"role":"provider","annex_iii_points":["5(b)"]}' });
  assert.equal(request.role, 'deployer');
  assert.deepEqual(request.annex_iii_points, ['4(a)']);
  assert.equal(request.answers, undefined);
});

test('buildRequest rejects malformed answersJson and dates', () => {
  assert.throws(() => buildRequest({ description: 'x', answersJson: '{nope' }), /answersJson/);
  for (const wrong of ['"provider"', '["provider"]', '7']) assert.throws(() => buildRequest({ description: 'x', answersJson: wrong }), /must be a JSON object/, wrong);
  assert.equal(buildRequest({ description: 'x', answersJson: 'null' }).answers, undefined);
  assert.throws(() => buildRequest({ description: 'x', asOf: '02/08/2027' }), /asOf/);
  assert.equal(buildRequest({ description: 'x', asOf: ' 2027-08-02 ' }).as_of, '2027-08-02');
});

test('parsePoints reads codes, prefixes and "none"', () => {
  assert.equal(parsePoints(undefined), null);
  assert.equal(parsePoints('  '), null);
  assert.deepEqual(parsePoints('none'), []);
  assert.deepEqual(parsePoints('NONE'), []);
  assert.deepEqual(parsePoints('4(a), 5(b)'), ['4(a)', '5(b)']);
  assert.deepEqual(parsePoints('Annex III 4(a)'), ['4(a)']);
  assert.deepEqual(parsePoints('Annex III point 4(a); annex iii 5(b)'), ['4(a)', '5(b)']);
  assert.deepEqual(parsePoints(['1(a)', 2]), ['1(a)', '2']);
});

test('parsePoints reads the spellings a model sends as the same Annex III point', () => {
  for (const spelling of ['4(a)', '4 (a)', '4a', '4.a', '4(A)', '(4)(a)', 'Annex III(4)(a)', 'Annex III, point 4(a)', '4(a).', '4(a) - recruitment', '["4(a)"]']) {
    assert.deepEqual(parsePoints(spelling), ['4(a)'], spelling);
  }
  assert.deepEqual(parsePoints('4(a) and 5(b)'), ['4(a)', '5(b)']);
  assert.deepEqual(parsePoints('Annex III point 2'), ['2']);
  assert.deepEqual(parsePoints('none of these'), []);
  assert.deepEqual(parsePoints([]), []);
});

test('an unknown Annex III point is refused, never read as "no Annex III use"', () => {
  // The engine takes the list as confirmed: an unknown code there turned a CV ranker from HIGH-RISK into MINIMAL.
  for (const wrong of ['4', '4(z)', '9(a)', '99(z)', 'employment', 'unknown', 'n/a', 'null', 'none confirmed', 'Article 6(2)', '4(a), 9(z)', ['4(a)', '9(z)']]) {
    assert.throws(() => parsePoints(wrong), (error) => error instanceof ActPathError && /is not an Annex III point/.test(error.message), String(wrong));
  }
  assert.throws(() => buildRequest({ description: 'x', annexIiiPoints: '4' }), /is not an Annex III point/);
  assert.throws(() => buildRequest({ description: 'x', answersJson: '{"annex_iii_points": ["employment"]}' }), /is not an Annex III point/);
  assert.deepEqual(buildRequest({ description: 'x', answersJson: '{"annex_iii_points": "4 (a)"}' }).annex_iii_points, ['4(a)']);
});

test('labelFor maps verdicts to Jira labels', () => {
  assert.equal(labelFor('HIGH-RISK'), 'aiact-high-risk');
  assert.equal(labelFor('PROHIBITED'), 'aiact-prohibited');
  assert.equal(labelFor('POSSIBLY PROHIBITED'), 'aiact-prohibited');
  assert.equal(labelFor('NOT HIGH-RISK'), 'aiact-not-high-risk');
  assert.equal(labelFor('TRANSPARENCY'), 'aiact-transparency');
  assert.equal(labelFor(null), null);
  assert.equal(labelFor('---'), null);
});

test('forAgent returns the question and how to answer when input is needed', () => {
  const out = forAgent({
    status: 'needs_input', system: { role: null }, question: { id: 'role', question: 'Who?', options: [] },
    candidate_uses: [{ point_code: '4(a)' }], disclaimer: 'd',
  }, { kind: 'text' });
  assert.equal(out.status, 'needs_input');
  assert.equal(out.question.id, 'role');
  assert.match(out.howToAnswer, /answersJson/);
  assert.equal(out.verdict, undefined);
});

test('forAgent returns verdict, duties with links and provenance when classified', () => {
  const out = forAgent(classified, { kind: 'jira', issueKey: 'AI-1' });
  assert.equal(out.verdict.label, 'HIGH-RISK');
  assert.equal(out.duties.length, 2);
  assert.deepEqual(out.duties[0], {
    id: 'ai_literacy', title: 'Help your staff understand the AI they use', summary: 's', article: 'Article 4(1)',
    url: 'https://eur-lex.europa.eu/x#art_4', appliesFrom: '2025-02-02', inForce: true,
  });
  assert.equal(out.dutyCount, 3);
  assert.equal(out.candidateUses, undefined);
  assert.equal(out.source.issueKey, 'AI-1');
});

test('forAgent tells the agent to translate when the work item text is not English', () => {
  const german = 'Wir nutzen eine KI, die Bewerbungen automatisch sortiert und die besten Kandidaten für Vorstellungsgespräche auswählt und bewertet.';
  const out = forAgent({ ...classified, verdict: { ...classified.verdict, label: 'MINIMAL' } }, { kind: 'jira', issueKey: 'AI-2' }, {}, { text: german });
  assert.deepEqual(out.notices, ['non_english']);
  assert.match(out.languageNote, /English translation/);
  assert.match(out.languageNote, /must not be presented as final/);
  const fromRequest = forAgent(classified, { kind: 'text' }, { description: german });
  assert.deepEqual(fromRequest.notices, ['non_english']);
  const english = forAgent(classified, { kind: 'text' }, { description: 'Our HR team uses a vendor AI tool that ranks job applicants and filters out CVs before a recruiter sees them.' });
  assert.equal(english.notices, undefined);
  assert.equal(english.languageNote, undefined);
});

test('issueProperty stores searchable fields', () => {
  const value = issueProperty(classified, { role: 'deployer' });
  assert.equal(value.riskLabel, 'HIGH-RISK');
  assert.equal(value.annexIiiPoints, '4(a)');
  assert.equal(value.nextDeadline, '2027-12-02');
  assert.deepEqual(value.articles, ['Article 4(1)', 'Article 26(2)']);
  assert.equal(value.classifiedOn, new Date().toISOString().slice(0, 10));
});

test('commentAdf builds a valid ADF document with linked articles', () => {
  const doc = commentAdf(classified);
  assert.equal(doc.type, 'doc');
  assert.equal(doc.version, 1);
  const json = JSON.stringify(doc);
  assert.match(json, /HIGH-RISK/);
  assert.match(json, /"href":"https:\/\/eur-lex.europa.eu\/x#art_4"/);
  assert.match(json, /applies from 2027-12-02/);
  assert.match(json, /in force since 2025-02-02/);
  assert.match(json, /and 1 more duties/);
  const list = doc.content.find((node) => node.type === 'bulletList');
  assert.equal(list.content.length, 2);
  // ADF rejects empty text nodes.
  const walk = (node) => {
    if (node.type === 'text') assert.ok(node.text.length > 0 || node.text === '', 'text node');
    (node.content ?? []).forEach(walk);
  };
  walk(doc);
});

test('commentAdf never emits empty text nodes, which Jira rejects', () => {
  const empties = [];
  const walk = (node) => {
    if (node.type === 'text' && node.text === '') empties.push(node);
    (node.content ?? []).forEach(walk);
  };
  walk(commentAdf({ ...classified, duties: [{ ...classified.duties[0], applies_from: null }] }));
  assert.deepEqual(empties, []);
});

test('dutyDates prefers the full deadline list and falls back to counting the returned duties', () => {
  assert.deepEqual(dutyDates({ deadlines: [{ date: '2027-12-02', duty_count: 9 }, { date: '2025-02-02', duty_count: 1 }, { date: null, duty_count: 2 }] }),
    [{ date: '2025-02-02', count: 1 }, { date: '2027-12-02', count: 9 }]);
  assert.deepEqual(dutyDates({
    duties: [{ applies_from: '2026-08-02' }, { applies_from: '2026-08-02' }, { applies_from: null }],
    next_deadline: { date: '2027-12-02', duty_count: 4 },
  }), [{ date: '2026-08-02', count: 2 }, { date: '2027-12-02', count: 4 }]);
  assert.deepEqual(dutyDates({}), []);
  assert.ok(Array.isArray(issueProperty({ verdict: {}, duties: [] }, {}).dutyDates));
});

test('the app key header is sent only when the encrypted Forge variable is set', async () => {
  const { keyHeader } = await import('../src/actpath.js');
  assert.deepEqual(keyHeader({}), {});
  assert.deepEqual(keyHeader({ ACTPATH_API_KEY: '  ' }), {});
  assert.deepEqual(keyHeader({ ACTPATH_API_KEY: 'k1' }), { 'X-ActPath-Key': 'k1' });
});

test('forAgent tells the agent when the text negates, removes or quotes the AI practice', () => {
  const result = { status: 'classified', verdict: { label: 'PROHIBITED' }, system: {} };
  const out = forAgent(result, { kind: 'text' }, { description: 'The emotion recognition feature for employees was removed in v2.' });
  assert.deepEqual(out.notices, ['not_real_use']);
  assert.match(out.realUseNote, /ask whether the system really does/);
  const plain = forAgent(result, { kind: 'text' }, { description: 'The AI detects the emotions of employees on camera.' });
  assert.equal(plain.notices, undefined);
});
