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
  for (const label of ['pass', 'fail', 'skipped']) if (!new RegExp(`^ℹ ${label} \\d+\\r?$`, 'm').test(text)) {
    throw new Error(`Missing Node runner summary for ${label}.`);
  }
  const stat = (label) => pick(text, new RegExp(`^ℹ ${label} (\\d+)\\r?$`, 'm'));
  return { pass: stat('pass'), fail: stat('fail'), skip: stat('skipped'), expected: 0 };
};
const playwright = (text) => {
  const lines = text.split('\n').filter((line) => /^\s*\d+ (?:passed|failed|skipped|did not run)\b/.test(line));
  if (!lines.length) throw new Error('Missing Playwright runner summary.');
  const result = lines.join('\n');
  return { pass: term(result, 'passed'), fail: term(result, 'failed'),
    skip: term(result, 'skipped') + term(result, 'did not run'), expected: 0 };
};
const suites = [['pytest', pytest], ['node', node], ['playwright', playwright]].map(([name, parse]) => {
  const text = read(name);
  if (!text && name !== 'playwright') throw new Error(`Missing ${name} result log.`);
  return [name, text ? parse(text) : { pass: 0, fail: 0, skip: 0, expected: 0 }];
});
const total = Object.fromEntries(['pass', 'fail', 'skip', 'expected'].map((key) =>
  [key, suites.reduce((sum, [, count]) => sum + count[key], 0)]));
const headline = `TOTAL: ${total.pass} passed, ${total.fail} failed, ${total.skip} skipped (${suites.map(([name, count]) => `${name} ${count.pass}`).join(', ')})`;
const live = read('live');
const liveSummary = live ? node(live) : null;
const details = [
  `Expected failures excluded: ${total.expected}.`,
  liveSummary
    ? `Loopback-only checks excluded: ${liveSummary.pass} passed, ${liveSummary.fail} failed, ${liveSummary.skip} skipped.`
    : 'Loopback-only checks were not run.',
];
console.log(details.join('\n'));
console.log(headline);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${headline}\n\n${details.join('\n')}\n`);
process.exitCode = total.fail || liveSummary?.fail ? 1 : 0;
