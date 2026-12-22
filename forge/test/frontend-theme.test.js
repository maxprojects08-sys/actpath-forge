import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Light and dark mode come from Atlassian design tokens. A hard-coded colour would look wrong in one of them.
async function sources(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await sources(path));
    else if (/\.(jsx?|tsx?)$/.test(entry.name)) out.push(path);
  }
  return out;
}

test('the UI uses design tokens only, so it works in light and dark mode', async () => {
  const dir = new URL('../src/frontend/', import.meta.url).pathname;
  for (const file of await sources(dir)) {
    const code = (await readFile(file, 'utf8')).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(code, /#[0-9a-f]{3,8}\b(?![-\w])|rgba?\(|hsla?\(/i, `${file} has a hard-coded colour`);
  }
});

test('in the features every text has a box of its own, so that Jira does not push it away from its icon or label', async () => {
  const dir = new URL('../src/frontend/features/', import.meta.url).pathname;
  for (const file of await sources(dir)) {
    const code = await readFile(file, 'utf8');
    for (const { index } of code.matchAll(/<Text(?=[\s>])(?![^>]*as="strike")/g)) {
      const line = code.slice(0, index).split('\n').length;
      assert.match(code.slice(0, index), /<(?:Box|SectionMessage)(?:\s[^<]*)?>\s*$/, `${file}:${line} needs BoxedText (components/BoxedText.jsx)`);
    }
  }
});
