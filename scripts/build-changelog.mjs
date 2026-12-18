import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const root = new URL('../', import.meta.url);
const target = new URL('CHANGELOG.md', root);
const repository = 'https://github.com/maxprojects08-sys/actpath-forge';
const { values } = parseArgs({ options: { ref: { type: 'string' }, check: { type: 'boolean' } } });

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function markdown(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\\\[\]_*`]/g, '\\$&');
}

const existing = values.check ? readFileSync(target, 'utf8') : null;
const pinned = existing?.match(/^<!-- Git history snapshot: ([a-f0-9]{40}) -->$/m)?.[1];
if (values.check && !values.ref && !pinned) throw new Error('CHANGELOG.md must identify the source commit.');
const ref = values.ref ?? pinned ?? 'origin/main';
const commit = git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`);

const releases = new Map();
let version = 'Unreleased';
const rows = git('log', '--first-parent', '--format=%H%x09%cs%x09%D%x09%s', commit);
for (const row of rows.split('\n')) {
  const [hash, date, decorations, ...message] = row.split('\t');
  const tag = /(?:^|, )tag: (v?\d+\.\d+\.\d+(?:[-+][\w.-]+)?)(?:, |$)/.exec(decorations)?.[1];
  if (tag) version = tag;
  const subject = message.join('\t');
  const squash = /^(.*?)\s+\(#(\d+)\)$/.exec(subject);
  const mergeNumber = /^Merge pull request #(\d+) from /.exec(subject)?.[1];
  const number = squash?.[2] ?? mergeNumber;
  if (!number) continue;
  const title = squash?.[1] ?? git('show', '-s', '--format=%b', hash).split('\n')[0];
  if (!releases.has(version)) releases.set(version, new Map());
  const dates = releases.get(version);
  if (!dates.has(date)) dates.set(date, []);
  dates.get(date).push(`- ${markdown(title || subject)} ([#${number}](${repository}/pull/${number}))`);
}

const content = [
  '# Changelog',
  '',
  `<!-- Git history snapshot: ${commit} -->`,
  '',
  'Merged pull requests from the first-parent history of `main`. Release headings use Git tags when available.',
  'Regenerate with `node scripts/build-changelog.mjs --ref origin/main` after fetching main.',
  '',
  ...[...releases].flatMap(([release, dates]) => [
    `## ${release}`, '',
    ...[...dates].flatMap(([date, entries]) => [`### ${date}`, '', ...entries, '']),
  ]),
].join('\n');
if (values.check) {
  if (content !== existing) throw new Error('CHANGELOG.md differs from its Git history snapshot.');
} else {
  writeFileSync(target, content);
}
