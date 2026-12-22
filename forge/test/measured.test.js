import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const measures = JSON.parse(readFileSync(new URL('../src/legal/measured.json', import.meta.url), 'utf8'));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test('generated measurements match the source evidence', () => {
  execFileSync(process.execPath, ['scripts/build-measured.mjs', '--check'], { cwd: new URL('..', import.meta.url) });
});

test('measurements are collapsed initially and each evidence row renders when opened', async () => {
  const outfile = fileURLToPath(new URL('../node_modules/.actpath-test/measured-test.mjs', import.meta.url));
  mkdirSync(fileURLToPath(new URL('../node_modules/.actpath-test/', import.meta.url)), { recursive: true });
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('../src/frontend/components/MeasuredBox.jsx', import.meta.url))], bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'transform', external: ['react'], alias: { '@forge/react': fileURLToPath(new URL('./support/forge-react-mock.js', import.meta.url)) } });
  writeFileSync(outfile, bundle.outputFiles[0].text);
  const { MeasuredBox } = await import(pathToFileURL(outfile).href);
  let renderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(MeasuredBox)); });
  assert.equal(renderer.root.findAllByType('Link').length, 0);
  await act(async () => { renderer.root.findByType('Button').props.onClick(); });
  // The table's props hold React elements, so the text is collected from what is rendered.
  const textOf = (node) => (typeof node === 'string' ? node : (node?.children ?? []).map(textOf).join(' '));
  const text = textOf(renderer.root);
  for (const measure of measures) {
    assert.ok(text.includes(measure.name));
    assert.ok(text.includes(measure.result));
    assert.ok(renderer.root.findAllByType('Link').some((link) => link.props.href.endsWith(`/${measure.evidence}`)));
  }
  assert.match(text, /Free-text understanding is the weak spot/);
});

test('the component contains no numeric literals or numeric text', () => {
  const source = readFileSync(new URL('../src/frontend/components/MeasuredBox.jsx', import.meta.url), 'utf8');
  // Digits of the layout (spacing tokens, column widths, the heading level) are not results.
  const code = source.replaceAll('maxprojects08-sys', 'owner').replace(/space\.\d+/g, 'space.token').replace(/\bwidth: \d+/g, 'width').replace(/level="h\d"/g, 'level');
  assert.doesNotMatch(code, /\d/);
});
