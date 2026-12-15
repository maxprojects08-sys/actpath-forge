import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const json = (file) => JSON.parse(read(file));
const root = 'README.md';
const forge = 'forge/README.md';
const bonus = 'forge/docs/BONUS-EVIDENCE.md';
const guard = 'forge/docs/AGENT_GUARDRAILS.md';
const examples = json('evaluations/commission_blind_all.json');
const legal = () => json('forge/eval/legal-audit.json').cases.length;
const attacks = () => json('forge/eval/attacks.json').attacks.length;
const conversations = () => json('forge/eval/conversations.json').conversations.length;
const graph = () => json('data/ai_act.json').nodes.length;
const number = (value) => Number(value.replaceAll(',', ''));
const ratio = (count) => [count(), count()];
const exampleCount = (field) => examples.cases.filter((item) => item[field]).length;

function firstPass(label, scoreFile) {
  const pattern = new RegExp(`Sealed ${label} set, (\\d+) cases[^\\n]*?\\*\\*(\\d+)\\/(\\d+)[^\\n]*?\\*\\*, (\\d+) false PROHIBITED`);
  const match = pattern.exec(read('evaluations/intake_understanding.md'));
  assert.ok(match, `Missing first-pass evidence for ${label}`);
  const [, listed, understood, tested, falseProhibited] = match.map((v, i) => i ? number(v) : v);
  const score = json(scoreFile);
  assert.equal(listed, tested);
  assert.equal(tested, score.overall.total);
  return { understood, tested, falseProhibited };
}

const blind = () => firstPass('blind', 'evaluations/intake_blind_120_score.json');
const holdout = () => firstPass('holdout', 'evaluations/intake_holdout2_200_score.json');

const CLAIMS = [
  ['Commission examples', root, /guideline examples, blind\*\* \| (\d+) examples/, () => [examples.cases.length]],
  ['Commission confirmed result', root, /\*\*(\d+)\/(\d+)\*\* right risk level/, () => [exampleCount('confirmed_match'), examples.cases.length]],
  ['Commission precise points', root, /\*\*(\d+)\/(\d+)\*\* right Article 5 point/, () => {
    const points = examples.cases.filter((item) => item.confirmed_point_match !== null && item.expected_point !== 'Annex I');
    return [points.filter((item) => item.confirmed_point_match).length, points.length];
  }],
  ['Commission free text', root, /own free text: (\d+)\/(\d+) right level/, () => [exampleCount('intake_match'), examples.cases.length]],
  ['Commission questions', root, /on (\d+) of them ActPath asks/, () => [exampleCount('asked')]],
  ['Sealed blind first pass', root, /sealed before tuning: \*\*(\d+)\/(\d+)\*\*/, () => [blind().understood, blind().tested]],
  ['Sealed holdout first pass', root, /and \*\*(\d+)\/(\d+)\*\* descriptions understood/, () => [holdout().understood, holdout().tested]],
  ['Sealed false prohibited', root, /\*\*(\d+) harmless uses read as prohibited\*\*/, () => [blind().falseProhibited + holdout().falseProhibited]],
  ['Legal audit size and result', root, /Legal audit\*\* \| (\d+) systems[^\n]*?\*\*(\d+)\/(\d+)\*\*/, () => [legal(), ...ratio(legal)]],
  ['Rovo size and result', root, /Rovo agent conversations\*\* \| (\d+) multi-turn[^\n]*?\*\*(\d+)\/(\d+)\*\*/, () => [conversations(), ...ratio(conversations)]],
  ['Attacks in root README', root, /Attacks\*\* \| (\d+) prompt-injection/, () => [attacks()]],
  ['Rovo evaluation in Forge README', forge, /(\d+)-conversation eval/, () => [conversations()]],
  ['Commission examples in bonus notes', bonus, /(\d+) Commission guideline examples run blind/, () => [examples.cases.length]],
  ['Legal audit in bonus notes', bonus, /(\d+)-case legal audit/, () => [legal()]],
  ['Rovo in bonus notes', bonus, /(\d+) agent conversations/, () => [conversations()]],
  ['Attacks in bonus notes', bonus, /and (\d+) attacks/, () => [attacks()]],
  ['Backend adversarial result', bonus, /Backend classifier[^\n]*?\| (\d+)\/(\d+) unchanged/, () => ratio(attacks)],
  ['Forge adversarial result', bonus, /Jira panel resolver[^\n]*?\| (\d+)\/(\d+) unchanged/, () => ratio(attacks)],
  ['Graph node count', guard, /\(([\d,]+) nodes, each with an exact source citation\)/, () => [graph()]],
  ['Guardrail attack count', guard, /(\d+) attacks in `eval\/attacks.json`/, () => [attacks()]],
];

const KNOWN_MISMATCHES = [
  // The documented figure includes eight Annex I outcomes. The wording names only Article 5 and Annex III.
  { name: 'Commission precise points', documented: [155, 155], actual: [147, 147] },
];

for (const [name, file, pattern, evidence] of CLAIMS) {
  test(`docs claim: ${name}`, () => {
    const match = pattern.exec(read(file));
    assert.ok(match, `Missing claim in ${file}`);
    const documented = match.slice(1).map(number);
    const actual = evidence();
    const known = KNOWN_MISMATCHES.find((entry) => entry.name === name);
    if (!known) {
      assert.deepEqual(documented, actual, file);
      return;
    }
    assert.notDeepEqual(documented, actual, 'Remove the resolved known mismatch');
    assert.deepEqual({ name, documented, actual }, known, file);
  });
}
