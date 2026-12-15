import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const manifest = parse(read('manifest.yml')).modules;

test('canonical skill tools exist and its front matter matches the installed skill', () => {
  const skill = read('skills/ai-act-screening/SKILL.md');
  const keys = new Set(manifest.action.map(({ key }) => key));
  const canonical = manifest['rovo:skill'].find(({ key }) => key === 'ai-act-screening');
  const header = parse(skill.split('---')[1]);
  assert.equal(header.name, canonical.key);
  assert.deepEqual(header['allowed-tools'].split(' '), canonical.dependencies.tools);
  for (const [, action] of skill.matchAll(/`((?:classify|compare|export|save|create|publish|list)-[a-z-]+)`/g)) {
    assert.ok(keys.has(action), action);
  }
  for (const action of keys) assert.ok(read('docs/MCP.md').includes(`| \`${action}\` |`), action);
});

test('both skills and the OAuth checklist link to repository paths that exist', () => {
  for (const file of ['skills/ai-act-screening/SKILL.md', 'skills/actpath-eu-ai-act/SKILL.md', 'docs/MCP.md']) {
    for (const [, path] of read(file).matchAll(/\]\((\.\.?\/[^)#]+)(?:#[^)]*)?\)/g)) {
      assert.ok(existsSync(new URL(path, new URL(file, root))), `${file}: ${path}`);
    }
  }
});
