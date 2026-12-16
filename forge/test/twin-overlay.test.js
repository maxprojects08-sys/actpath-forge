import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { parse } from 'yaml';
import { overlayTwin } from '../marketplace/twin-overlay.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const listingId = 'ari:cloud:ecosystem::app/620184ea-6dc0-4bfb-b88c-d56600037db1';
const mode = 'src/engine/mode.js';

async function tempCopy(t) {
  const dir = await mkdtemp(join(tmpdir(), 'actpath-twin-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  // Real resource files are needed by the manifest validator.
  for (const folder of ['src', 'prompts', 'static']) {
    await cp(join(root, folder), join(dir, folder), { recursive: true });
  }
  await cp(join(root, 'manifest.yml'), join(dir, 'manifest.yml'));
  // PackageValidator requires a real file matching the glob, even offline.
  // This fixture checks the overlay, not the bundle's integrity (engine-local.test.js).
  await mkdir(join(dir, 'engine/build'), { recursive: true });
  await writeFile(join(dir, 'engine/build/bundle.json'), '{}');
  return dir;
}

test('listing overlay keeps the judged manifest and mode byte-identical and validates offline', async (t) => {
  const original = await readFile(join(root, 'manifest.yml'), 'utf8');
  const originalMode = await readFile(join(root, mode), 'utf8');
  const judged = parse(original);
  const dir = await tempCopy(t);
  await overlayTwin(dir, listingId);
  const twinText = await readFile(join(dir, 'manifest.yml'), 'utf8');
  const twin = parse(twinText);
  assert.notEqual(judged.app.id, listingId);
  assert.equal(twin.app.id, listingId);
  assert.equal(twin.permissions.external, undefined);
  assert.equal(twin.modules.webtrigger, undefined);
  assert.ok(!twin.modules.function.some((fn) => fn.key === 'evidence-download-fn'));
  assert.ok(!JSON.stringify(twin).includes('https://'), 'no external URLs even in icon fields');
  assert.equal(twin.app.runtime.memoryMB, 1024);
  assert.deepEqual(twin.app.package.extraFiles, ['engine/build/**']);
  assert.deepEqual(twin.permissions.scopes, judged.permissions.scopes);
  assert.deepEqual(twin.resources, judged.resources);
  assert.deepEqual(twin.modules['graph:connector'].map((m) => m.icons),
    judged.modules['graph:connector'].map(() => ({ light: 'resource:icons;actpath.svg', dark: 'resource:icons;actpath.svg' })));
  assert.match(await readFile(join(dir, mode), 'utf8'), /export const ENGINE_MODE = 'local';/);
  assert.equal(await readFile(join(root, 'manifest.yml'), 'utf8'), original);
  assert.equal(await readFile(join(root, mode), 'utf8'), originalMode);
  assert.match(originalMode, /export const ENGINE_MODE = 'remote';/);
  assert.deepEqual(judged.permissions.external.fetch.backend.map((entry) => entry.address),
    ['https://actpath-forge-api.vercel.app']);

  // Validate from the temporary directory so the package glob is checked there,
  // not against an unrelated bundle in the judged checkout.
  const validator = require.resolve('@forge/manifest');
  const result = JSON.parse(execFileSync(process.execPath, ['-e',
    `const {validate}=require(${JSON.stringify(validator)}); validate(false, 'manifest.yml').then(r=>console.log(JSON.stringify(r.errors??[])))`],
    { cwd: dir, encoding: 'utf8' }));
  // Same single, documented schema-version gap as manifest.test.js.
  assert.deepEqual(result.map((e) => e.message).filter((m) => m !== "app should NOT have additional property 'rovo'"), []);
});

test('overlay refuses the judged ID, invalid input and the original checkout', async (t) => {
  const dir = await tempCopy(t);
  const manifest = await readFile(join(dir, 'manifest.yml'), 'utf8');
  await assert.rejects(overlayTwin(dir, parse(manifest).app.id), /distinct/);
  await assert.rejects(overlayTwin(dir, 'invalid'), /valid app ID/);
  await assert.rejects(overlayTwin(root, listingId), /temporary copy/);
  assert.equal(await readFile(join(dir, 'manifest.yml'), 'utf8'), manifest);
});
