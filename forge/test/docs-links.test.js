import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const repo = '/maxprojects08-sys/actpath-forge';
const ignored = new Set(['.git', 'node_modules', 'codex-sync', 'evaluations/llm_baseline']);

function files(dir, matcher) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    if (ignored.has(entry.name) || ignored.has(relative(root, path))) return [];
    if (entry.isDirectory()) return files(path, matcher);
    return entry.isFile() && matcher.test(entry.name) ? [path] : [];
  });
}

function prose(text) {
  let opening = null;
  return text.split(/\r?\n/).map((line) => {
    const fence = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence && !opening) { opening = fence; return ''; }
    if (!opening) return line;
    if (fence?.[0] === opening[0] && fence.length >= opening.length) opening = null;
    return '';
  }).join('\n');
}

function anchors(text) {
  const values = new Set();
  for (const match of prose(text).matchAll(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$|^([^\n]+)\n(?:=+|-+)\s*$/gm)) {
    const heading = (match[1] ?? match[2]).trim().toLowerCase().replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    if (!heading) continue;
    let slug = heading;
    for (let i = 1; values.has(slug); i += 1) slug = `${heading}-${i}`;
    values.add(slug);
  }
  for (const [, id] of text.matchAll(/\b(?:id|name)="([^"]+)"/g)) values.add(id);
  return values;
}

function targets(text) {
  const source = prose(text);
  const inline = [...source.matchAll(/\]\(\s*(?:<([^>]+)>|((?:[^\s()]|\([^()]*\))+))(?:\s+"[^"]*")?\s*\)/g)]
    .map((match) => match[1] ?? match[2]);
  const refs = [...source.matchAll(/^\s{0,3}\[[^\]]+\]:\s*(?:<([^>]+)>|(\S+))/gm)].map((match) => match[1] ?? match[2]);
  const citations = [...source.matchAll(/https?:\/\/eur-lex\.europa\.eu\/[^\s<>()"`\]]+/g)]
    .map(([url]) => url.replace(/[.,;:]$/, ''));
  const github = [...source.matchAll(/https:\/\/github\.com\/maxprojects08-sys\/actpath-forge\/(?:blob|tree)\/[^\s<>()"`\]]+/g)]
    .map(([url]) => url.replace(/[.,;:]$/, ''));
  return new Set([...inline, ...refs, ...citations, ...github]);
}

function legalLink(url) {
  if (url.protocol !== 'https:') return false;
  if (/^\/eli\/(?:reg|dir|dec)\/\d{4}\/\d+(?:\/(?:oj|\d{4}-\d{2}-\d{2})(?:\/[a-z]{3}(?:\/(?:pdf|html))?)?)?\/?$/.test(url.pathname)) {
    return !url.hash || /^#(?:art_|anx_|rct_|page=)[\w.-]+$/.test(url.hash);
  }
  return /^\/legal-content\/(?:[A-Z]{2}\/)?(?:TXT\/|TXT\/HTML\/|TXT\/PDF\/)?$/.test(url.pathname)
    && /^CELEX:[0-9][0-9]{4}[A-Z]{1,2}\d{4}(?:-\d{8})?$/.test(url.searchParams.get('uri') ?? '')
    && (!url.hash || /^#(?:art_|anx_|rct_|page=)[\w.-]+$/.test(url.hash));
}

function problem(file, target) {
  if (target.startsWith('//')) return null;
  const remote = /^[\w+.-]+:/.test(target) ? new URL(target) : null;
  let path;
  let bookmark;
  if (remote) {
    if (remote.hostname === 'eur-lex.europa.eu') return legalLink(remote) ? null : 'noncanonical EUR-Lex URL';
    if (remote.hostname !== 'github.com' || !remote.pathname.startsWith(repo + '/')) return null;
    const match = /^\/(?:blob|tree)\/[^/]+\/(.+)$/.exec(remote.pathname.slice(repo.length));
    if (!match) return null;
    path = resolve(root, decodeURIComponent(match[1]));
    bookmark = remote.hash.slice(1);
  } else {
    const [href, hash] = target.split('#', 2);
    path = href ? resolve(dirname(file), decodeURIComponent(href.split('?')[0])) : file;
    bookmark = hash;
  }
  if (!existsSync(path)) return 'missing path';
  if (!bookmark || /^L\d+(?:-L\d+)?$/.test(bookmark)) return null;
  if (statSync(path).isDirectory()) path = resolve(path, 'README.md');
  if (basename(path).endsWith('.md') && (!existsSync(path) || !anchors(readFileSync(path, 'utf8')).has(decodeURIComponent(bookmark)))) {
    return 'missing heading';
  }
  return null;
}

test('Markdown destinations and EUR-Lex citations resolve offline', () => {
  const failures = [];
  for (const file of files(root, /\.md$/)) {
    for (const target of targets(readFileSync(file, 'utf8'))) {
      const issue = problem(file, target);
      if (issue) failures.push(`${relative(root, file)} | ${target} | ${issue}`);
    }
  }
  for (const file of files(resolve(root, 'forge/src'), /\.[jm]sx?$/)) {
    const text = readFileSync(file, 'utf8');
    for (const [url] of text.matchAll(/https?:\/\/eur-lex\.europa\.eu\/[^\s<>()'"`\]]+/g)) {
      if (!legalLink(new URL(url))) failures.push(`${relative(root, file)} | ${url} | noncanonical EUR-Lex URL`);
    }
    for (const [, article] of text.matchAll(/"?(?:article|legal_basis)"?\s*:\s*['"](Article [^'"]+)['"]/g)) {
      if (!/^Article \d+[a-z]?(?:\(\d+[a-z]?\))?(?:\([a-z]+\))?(?:$|[ ,;])/.test(article)) {
        failures.push(`${relative(root, file)} | ${article} | malformed article reference`);
      }
    }
  }
  assert.deepEqual([...new Set(failures)].sort(), []);
});
