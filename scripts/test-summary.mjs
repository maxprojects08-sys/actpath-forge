import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const directory = process.argv[2];
const read = (suite) => {
  const path = join(directory, suite);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
};
const pick = (text, pattern) => Number(pattern.exec(text)?.[1]?.replaceAll(',', '') ?? 0);
const term = (text, label) => pick(text, new RegExp(`(?:^|\\s)([\\d,]+) ${label}\\b`, 'm'));
const pytest = (text) => {
  const line = text.trimEnd().split('\n').at(-1).replace(/^=+|=+$/g, '').trim();
  if (!/\bin [\d.]+s\b/.test(line)) throw new Error('Missing pytest runner summary.');
  return { pass: term(line, 'passed'), fail: term(line, 'failed') + term(line, 'errors?') + term(line, 'xpassed'),
    skip: term(line, 'skipped'), expected: term(line, 'xfailed') };
};
const node = (text) => {
  for (const label of ['pass', 'fail', 'skipped']) if (!new RegExp(`^(?:ℹ|#) ${label} \\d+\\r?$`, 'm').test(text)) {
    throw new Error(`Missing Node runner summary for ${label}.`);
  }
  const stat = (label) => pick(text, new RegExp(`^(?:ℹ|#) ${label} (\\d+)\\r?$`, 'm'));
  return { pass: stat('pass'), fail: stat('fail'), skip: stat('skipped'), expected: 0 };
};
const playwright = (text) => {
  const lines = text.split('\n').filter((line) => /^\s*\d+ (?:passed|failed|skipped|did not run)\b/.test(line));
  if (!lines.length) throw new Error('Missing Playwright runner summary.');
  const result = lines.join('\n');
  return { pass: term(result, 'passed'), fail: term(result, 'failed'),
    skip: term(result, 'skipped') + term(result, 'did not run'), expected: 0 };
};
// The live suite runs the Node tests the offline pass skips (they need the loopback API), so its passes count once.
const suites = [['pytest', pytest], ['node', node], ['live', node], ['playwright', playwright]].map(([name, parse]) => {
  const text = read(name);
  if (!text && name !== 'playwright' && name !== 'live') throw new Error(`Missing ${name} result log.`);
  return [name, text ? parse(text) : { pass: 0, fail: 0, skip: 0, expected: 0 }];
});
const byName = Object.fromEntries(suites);
if (read('live')) {
  // A few live-file tests also run offline; count at most the tests the offline pass skipped, so none counts twice.
  byName.live.pass = Math.min(byName.live.pass, byName.node.skip);
  byName.node.skip -= byName.live.pass;
}
const total = Object.fromEntries(['pass', 'fail', 'skip', 'expected'].map((key) =>
  [key, suites.reduce((sum, [, count]) => sum + count[key], 0)]));
// tests/test_matrix_legal.py::test_annex_iii_core_duties_for_each_role checks the same 50 role x point inputs as the
// role invariant in tests/test_metamorphic_forge.py (F-017), so those 50 passes count once.
const OVERLAP = byName.pytest.pass >= 50 ? 50 : 0;
total.pass -= OVERLAP;
const headline = `TOTAL: ${total.pass} passed, ${total.fail} failed, ${total.skip} skipped (${suites.map(([name, count]) => `${name} ${count.pass}`).join(', ')})`;
const details = [
  `Counted once: ${OVERLAP} pytest role checks that two suites share.`,
  `Expected failures excluded: ${total.expected}.`,
  read('live') ? 'Live Node tests ran against the loopback API; their skips in the offline pass are not counted as skips.'
    : 'Loopback API unavailable: the live Node tests did not run and are not counted.',
];
console.log(details.join('\n'));
console.log(headline);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${headline}\n\n${details.join('\n')}\n`);
process.exitCode = total.fail ? 1 : 0;
