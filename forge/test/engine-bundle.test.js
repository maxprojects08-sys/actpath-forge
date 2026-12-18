// Forge packages the function code with webpack. A dynamic import() whose specifier is an expression becomes a
// webpack context module that cannot resolve the engine files at run time ("Local legal engine could not
// initialize" in Forge, while plain Node works). Every runtime import of a bundled engine file must opt out of
// webpack with the webpackIgnore magic comment, so Node loads it from engine/build/ (app.package.extraFiles).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('local engine imports of bundled engine files are ignored by webpack', () => {
  const source = readFileSync(new URL('../src/engine/local.js', import.meta.url), 'utf8');
  const dynamic = source.match(/\bimport\(\s*(?!['"])[^)]*\)/g) ?? [];
  assert.ok(dynamic.length >= 2, 'expected the Pyodide and Relate dynamic imports');
  for (const call of dynamic) assert.match(call, /webpackIgnore:\s*true/, call);
});
