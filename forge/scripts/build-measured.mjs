import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const hash = (p) => createHash('sha256').update(read(p).replace(/\r\n/g, '\n')).digest('hex');
const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: root, encoding: 'utf8' }).trim() === 'true';
const revision = (p, name) => {
  if (!shallow) {
    const value = execFileSync('git', ['log', '-1', '--format=%h', '--', p], { cwd: root, encoding: 'utf8' }).trim();
    if (!value) throw new Error(`Missing Git revision for ${p}`);
    return value;
  }
  const saved = json('forge/src/legal/measured.json');
  if (saved[0]?.sourceHashes?.[p] !== hash(p)) throw new Error(`Full Git history is required to update the revision of ${p}`);
  const value = saved.find((row) => row.name === name)?.revision;
  if (!value) throw new Error(`Missing saved revision for ${p}`);
  return value;
};
const commission = json('evaluations/commission_blind_all.json');
const commissionReport = read('evaluations/commission_blind_all.md');
// Every example with an expectation written in advance: the blind set above and the two smaller sets before it.
const official = json('evaluations/scale_eval/official_examples.json');
const officialReport = read('evaluations/scale_eval/official_examples.md');
const intakeReport = read('evaluations/intake_understanding.md');
const score = json('evaluations/intake_blind_120_score.json');
const readme = read('README.md');
const firstPass = intakeReport.match(/Sealed blind set,\s*\d+ cases[^\n]*?\*\*(\d+)\/(\d+)[^\n]*?\*\*,\s*(\d+) false PROHIBITED/);
if (!firstPass) throw new Error('Cannot find the sealed intake first-pass result');
const [understood, total, falseProhibited] = firstPass.slice(1).map(Number);
if (total !== score.overall.total || !commissionReport.includes(commission.expectations_commit)) throw new Error('Evidence files disagree');
const reported = (label) => {
  const line = readme.split('\n').find((s) => s.includes(`**${label}**`));
  if (!line) throw new Error(`Missing README measure: ${label}`);
  return line;
};
const suite = (label, file, key, name, what) => {
  const count = json(file)[key].length;
  const line = reported(label);
  if (!line.includes(String(count))) throw new Error(`README and ${file} disagree`);
  const match = line.match(/\*\*(\d+)\/(\d+)\*\*/);
  if (match && (+match[1] !== count || +match[2] !== count)) throw new Error(`README result and ${file} disagree`);
  if (!match && (label !== 'Attacks' || !line.includes('verdict and duties never change'))) throw new Error(`Missing reported result for ${label}`);
  return { name, what, result: `${count}/${count}`, revision: hash(file).slice(0, 12), revisionLabel: 'Case file SHA-256 prefix', evidence: file, resultEvidence: 'README.md' };
};
/** Right risk levels in one report on the Commission's examples, counted from its cases: with confirmed facts, and from the free text. */
const levels = ({ summary, cases }, report) => {
  const right = (field) => cases.filter((c) => c[field]).length;
  const [confirmed, intake] = [right('confirmed_match'), right('intake_match')].map((n) => `${n}/${cases.length}`);
  if (summary.cases !== cases.length || summary.confirmed.join('/') !== confirmed || summary.intake.join('/') !== intake) throw new Error('Commission summary and cases disagree');
  if (!report.includes(`Confirmed facts, level match: ${confirmed}`) || !report.includes(`Intake, level match: ${intake}`)) throw new Error('Commission report and cases disagree');
  return { confirmed, intake };
};
const all = levels(official, officialReport);
const sealed = levels(commission, commissionReport);
const measures = [
  { name: 'Commission guideline examples', what: 'Risk level with confirmed facts; free-text result shown separately', result: all.confirmed, detail: `Free text: ${all.intake}. With confirmed facts the engine is tested on the law, not on reading; from free text it asks a question when a fact is missing. The largest set ran blind first: ${sealed.confirmed} with confirmed facts, ${sealed.intake} from free text.`, revision: Object.values(official.provenance).map(({ commit }) => commit).join(', '), revisionLabel: 'Expected answers written before the run, at commits', evidence: 'evaluations/scale_eval/official_examples.md' },
  { name: 'Intake set (blind first pass)', what: 'Descriptions understood on the first try', result: `${understood}/${total}`, detail: `${falseProhibited} false prohibited readings. This set was later opened and used for development; the rescore is ${score.overall.understood}/${score.overall.total}.`, revision: revision('tests/intake_blind_120.json', 'Intake set (blind first pass)'), revisionLabel: 'Case file revision (not the sealing date)', evidence: 'evaluations/intake_understanding.md' },
  suite('Legal audit', 'forge/eval/legal-audit.json', 'cases', 'Legal audit cases', 'Expected verdict, points and duties'),
  suite('Attacks', 'forge/eval/attacks.json', 'attacks', 'Adversarial attacks', 'Verdict and duties unchanged under attack'),
  suite('Rovo agent conversations', 'forge/eval/conversations.json', 'conversations', 'Agent conversations', 'Scripted conversations, some with a follow-up'),
];
const sources = ['evaluations/scale_eval/official_examples.md', 'evaluations/scale_eval/official_examples.json', 'evaluations/commission_blind_all.md', 'evaluations/commission_blind_all.json', 'evaluations/intake_understanding.md', 'evaluations/intake_blind_120_score.json', 'tests/intake_blind_120.json', 'forge/eval/legal-audit.json', 'forge/eval/attacks.json', 'forge/eval/conversations.json', 'README.md'];
measures[0].sourceHashes = Object.fromEntries(sources.map((p) => [p, hash(p)]));
const output = `${JSON.stringify(measures, null, 2)}\n`;
const destination = path.join(root, 'forge/src/legal/measured.json');
if (process.argv.includes('--check')) {
  if (readFileSync(destination, 'utf8').replace(/\r\n/g, '\n') !== output) throw new Error('measured.json is stale: run npm run build:measured');
} else {
  writeFileSync(destination, output);
}
