#!/usr/bin/env node
// What a judge meets first, checked in one command (run from the repo root; Node 22+, no login needed):
//   1. the installation link: one link everywhere in the repo, and the console page answers
//   2. the backend: healthcheck.mjs (health, region, one classification, latency)
//   3. the docs: every link in the README files, forge/docs and the Marketplace listing resolves
//      (relative paths and #anchors against the checkout, https links with a real request)
// Usage: node forge/scripts/judge-dry-run.mjs [--offline]   (--offline skips network checks)
// Exit code 0 only when every check passed.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const forgeDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(forgeDir, '..');
const offline = process.argv.includes('--offline');
const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`);
};

const docs = [
  'README.md', 'forge/README.md', 'forge/RUNBOOK.md', 'forge/SUBMISSION_CHECKLIST.md', 'forge/TEAMWORK_GRAPH.md', 'forge/marketplace/LISTING.md',
  ...readdirSync(join(forgeDir, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `forge/docs/${f}`),
].filter((f) => existsSync(join(root, f)));

// GitHub's heading anchors: lower case, spaces to hyphens, punctuation dropped.
const slug = (heading) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-');
const anchorsOf = (file) => new Set(readFileSync(file, 'utf8').split('\n')
  .filter((line) => /^#{1,6} /.test(line)).map((line) => slug(line.replace(/^#+ /, ''))));

// 1. Installation link
const INSTALL = /https:\/\/developer\.atlassian\.com\/console\/install\/[^\s)>"'`]+/g;
const links = new Map();
for (const file of docs) {
  for (const match of readFileSync(join(root, file), 'utf8').matchAll(INSTALL)) {
    links.set(match[0], [...(links.get(match[0]) || []), file]);
  }
}
if (links.size === 1) {
  const [[link, files]] = [...links];
  record('install link is the same everywhere', true, `${files.length} place(s)`);
  if (!offline) {
    const response = await fetch(link, { redirect: 'manual' }).catch((error) => ({ status: 0, error }));
    record('install link answers', response.status > 0 && response.status < 400, `HTTP ${response.status}`);
  }
} else {
  record('install link is the same everywhere', false,
    links.size ? `${links.size} different links: ${[...links.values()].map((f) => f.join(',')).join(' | ')}` : 'no link found');
}

// 2. Backend
if (!offline) {
  const health = spawnSync('node', [join(forgeDir, 'scripts', 'healthcheck.mjs')], { encoding: 'utf8' });
  record('backend health and one classification', health.status === 0,
    health.status === 0 ? '' : (health.stdout + health.stderr).trim().split('\n').slice(-3).join(' / '));
}

// 3. Links in the docs
const external = new Map();
let broken = 0;
for (const file of docs) {
  const text = readFileSync(join(root, file), 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^https?:\/\//.test(target)) {
      if (!target.startsWith('https://developer.atlassian.com/console/install/')) external.set(target, file);
      continue;
    }
    if (target.startsWith('mailto:')) continue;
    const [path, anchor] = target.split('#');
    const resolved = path ? resolve(dirname(join(root, file)), path) : join(root, file);
    if (!existsSync(resolved)) {
      broken += 1;
      record(`link in ${file}`, false, `${target} (no such file)`);
    } else if (anchor && resolved.endsWith('.md') && !anchorsOf(resolved).has(anchor)) {
      broken += 1;
      record(`link in ${file}`, false, `${target} (no heading #${anchor} in ${relative(root, resolved)})`);
    }
  }
}
if (!broken) record('relative links and anchors in the docs', true, `${docs.length} files`);
if (!offline) {
  let failed = 0;
  for (const [url, file] of external) {
    const response = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15000) })
      .catch(() => ({ status: 0 }));
    // Private GitHub pages answer 404 to anonymous requests; report them, they work for anyone with access.
    if (response.status === 0 || response.status >= 400) {
      failed += 1;
      record(`web link in ${file}`, false, `${url} (HTTP ${response.status})`);
    }
  }
  if (!failed) record('web links in the docs', true, `${external.size} links`);
}

const failures = results.filter((r) => !r.ok).length;
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll judge-facing checks passed.');
process.exit(failures ? 1 : 0);
