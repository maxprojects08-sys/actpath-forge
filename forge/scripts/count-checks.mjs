import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../..', import.meta.url));

export function parseForgeSummary(output) {
  function count(label) {
    const value = new RegExp(`^ℹ ${label} (\\d+)\r?$`, 'm').exec(output)?.[1];
    if (value === undefined) throw new Error(`Missing Node test summary: ${label}`);
    return Number(value);
  }
  return { passed: count('pass'), skipped: count('skipped') };
}

export function parsePytestCollection(output) {
  const match = /^(\d+)(?:\/\d+)? tests? collected\b/m.exec(output);
  if (!match) throw new Error('Missing pytest collection summary');
  return Number(match[1]);
}

export function parsePytestRun(output) {
  const summary = output.trimEnd().split('\n').at(-1);
  if (!/\bin [\d.]+s\b/.test(summary)) throw new Error('Missing pytest result summary');
  const count = (label) => Number(new RegExp(`(\\d+) ${label}\\b`).exec(summary)?.[1] ?? 0);
  return { passed: count('passed'), xfailed: count('xfailed'), skipped: count('skipped') };
}

function evaluate(read, exists, collection) {
  const suites = [
    ['Legal audit', 'forge/eval/legal-audit.json', 'cases', false, 'Collected as Python tests'],
    ['Attacks', 'forge/eval/attacks.json', 'attacks', false, 'Collected as Python tests and exercised across Forge surfaces'],
    ['Rovo conversations', 'forge/eval/conversations.json', 'conversations', true, 'Live cases excluded from the offline Forge pass count'],
    ['Blind Commission examples', 'evaluations/commission_blind_all.json', 'cases', true, 'Case catalog, separate from report-consistency tests'],
    ['Sealed blind intake', 'tests/intake_blind_120.json', null, true, 'First-pass case catalog'],
    ['Sealed holdout intake', 'tests/intake_holdout2_200.json', null, true, 'First-pass case catalog'],
  ];
  const entries = suites.map(([name, source, field, include, note]) => {
    const data = read(source);
    const cases = field ? data[field] : Array.isArray(data) ? data : data.cases;
    return { name, source, cases: cases.length, added: include ? cases.length : 0, note };
  });
  const metamorphic = 'evaluations/metamorphic.json';
  if (exists(metamorphic)) {
    const data = read(metamorphic);
    const collected = collection.includes('tests/test_metamorphic_forge.py::');
    entries.push({ name: 'Metamorphic cases', source: metamorphic, cases: data.total,
      added: collected ? 0 : data.passed,
      note: collected ? 'Already collected as Python cases' : 'Slow suite excluded from Python collection. Count recorded passes only' });
  }
  const axes = 'forge/preview/out/states.json';
  if (exists(axes)) {
    const count = read(axes).length;
    entries.push({ name: 'Chromium and axe preview states', source: axes, cases: count, added: count,
      note: 'One Playwright test per generated preview state, outside npm test' });
  }
  return entries;
}

function main(args) {
  const { values } = parseArgs({ args, options: { run: { type: 'boolean' } } });
  const run = (command, parameters, options = {}) => execFileSync(command, parameters, {
    cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, ...options,
  });
  const env = { ...process.env, ACTPATH_LIVE_URL: '', ACTPATH_RATE_PER_MINUTE: '0' };
  const forge = parseForgeSummary(run('npm', ['test', '--', '--test-reporter=spec'], {
    cwd: resolve(root, 'forge'), env,
  }));
  const collection = run('python', ['-m', 'pytest', '--collect-only', '-q'], { env });
  const python = { collected: parsePytestCollection(collection) };
  if (values.run) Object.assign(python, parsePytestRun(run('python', ['-m', 'pytest', '-q'], { env })));
  const evaluations = evaluate(
    (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8')),
    (path) => existsSync(resolve(root, path)),
    collection,
  );
  const summary = {
    date: new Date().toISOString().slice(0, 10),
    commit: run('git', ['rev-parse', 'HEAD']).trim(),
    commands: ['npm test -- --test-reporter=spec (forge/, offline)', 'python -m pytest --collect-only -q',
      ...(values.run ? ['ACTPATH_RATE_PER_MINUTE=0 python -m pytest -q'] : [])],
    forge, python, evaluations,
    total: forge.passed + python.collected + evaluations.reduce((sum, item) => sum + item.added, 0),
  };
  const table = [
    '| Suite | Count | Added | Source |',
    '| --- | ---: | ---: | --- |',
    `| Forge tests passed offline | ${forge.passed} | ${forge.passed} | \`forge/test/\` |`,
    `| Python tests collected | ${python.collected} | ${python.collected} | \`tests/\` |`,
    ...evaluations.map(({ name, cases, added, source, note }) => `| ${name} | ${cases} | ${added} | \`${source}\` (${note}) |`),
  ].join('\n');
  const report = `# Automated checks

**${summary.total.toLocaleString('en-US')} checks and evaluation cases** as of ${summary.date} at Git commit \`${summary.commit}\`.

${table}

The headline combines Forge passes, Python collection and distinct evaluation cases. The Python count follows
the default pytest marker filter. Collection does not attest that tests passed. Forge skipped ${forge.skipped} tests.
${values.run ? `The Python run passed ${python.passed}, with ${python.xfailed} expected failures and ${python.skipped} skips.\n` : ''}
Commands used

${summary.commands.map((command) => `- \`${command}\``).join('\n')}

Reproduce with \`node forge/scripts/count-checks.mjs\`. Add \`--run\` to execute Python tests and report expected failures.
`;
  writeFileSync(resolve(root, 'evaluations/check-count.json'), `${JSON.stringify(summary, null, 2)}\n`);
  writeFileSync(resolve(root, 'evaluations/check-count.md'), report);
  console.log(`${summary.total} checks and evaluation cases`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main(process.argv.slice(2));
