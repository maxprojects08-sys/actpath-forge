// Builds the demo page: index.html and demo/ at the repository root, which Vercel serves as plain files beside the API.
// usage: node demo-page/build.mjs [--report]   (from forge/, after npm ci)
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { BROWSERS, bundle, esbuild, forge, here, importBundled, modules, outputText, root } from './bundle.mjs';
import { sortAtomicCss } from './ui/sort-css.mjs';
import { themeCss } from './ui/theme.mjs';

const read = (file) => readFileSync(path.join(here, file), 'utf8');
const [result, { drawn }] = await Promise.all([bundle('main.jsx'), importBundled('prerender.jsx')]);
const minify = async (css) => (await esbuild.transform(css, { loader: 'css', minify: true, legalComments: 'none', target: BROWSERS })).code.trim();
/** The colour of each verdict. early.js runs before page.css is there, so it gets them from here. */
const colours = Object.fromEntries([...read('page.css').matchAll(/^\[data-level="(\w+)"\] \{ --flood: (#\w+);/gm)].map(([, level, colour]) => [level, colour]));
const early = (await esbuild.transform(read('early.js'), { minify: true, format: 'iife', target: BROWSERS, define: { LEVELS: JSON.stringify(drawn.levels), COLOURS: JSON.stringify(colours) } })).code.trim();
const files = {
  'demo/app.js': outputText(result, '.js'),
  'demo/app.css': await minify([themeCss(modules), read('ui/uikit.css'), sortAtomicCss(outputText(result, '.css')), read('page.css')].join('\n')),
  'demo/THIRD-PARTY.txt': licences(result.metafile),
  'index.html': read('index.html')
    .replace("script-src 'self'", `script-src 'self' 'sha256-${createHash('sha256').update(early).digest('base64')}'`)
    .replace('<!-- early -->', () => `<script>${early}</script>`)
    .replace('<!-- styles -->', `<style>${await minify(drawn.css)}</style>`)
    .replace('<!-- page -->', () => drawn.html),
};

mkdirSync(path.join(root, 'demo'), { recursive: true });
for (const [file, text] of Object.entries(files)) {
  writeFileSync(path.join(root, file), text);
  console.log(`${file}  ${(text.length / 1024).toFixed(0)} KB, ${(gzipSync(text).length / 1024).toFixed(0)} KB compressed`);
}
for (const font of ['inter-latin.woff2', 'sofia-sans-latin.woff2']) copyFileSync(path.join(here, 'fonts', font), path.join(root, 'demo', font));
copyFileSync(path.join(here, 'share.png'), path.join(root, 'demo/share.png'));
if (process.argv.includes('--report')) report(result.metafile);

/** The folder of the npm package a bundled file belongs to, or null for our own files. */
function packageOf(file) {
  const match = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file);
  return match ? path.join(forge, match[1]) : null;
}
/** Names, versions and full licence texts of everything from npm in the bundle. */
function licences(metafile) {
  const bundled = Object.values(metafile.outputs).flatMap(({ inputs }) => Object.entries(inputs)).filter(([, { bytesInOutput }]) => bytesInOutput > 0);
  const texts = new Map();
  const add = (text, name) => { if (!texts.has(text)) texts.set(text, new Set()); texts.get(text).add(name); };
  for (const folder of new Set(bundled.map(([file]) => packageOf(file)).filter(Boolean))) {
    const { name, version, license } = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'));
    const file = readdirSync(folder).find((entry) => /^licen[cs]e/i.test(entry));
    add(file ? readFileSync(path.join(folder, file), 'utf8').trim() : `License: ${license}`, `${name} ${version} (${license})`);
  }
  add(read('fonts/LICENSE-inter.txt').trim(), 'Inter, the typeface of the panel (OFL-1.1)');
  add(read('fonts/LICENSE-sofia-sans.txt').trim(), 'Sofia Sans Semi Condensed, the typeface of the page (OFL-1.1)');
  return `The page at / contains these open source packages.\n\n${[...texts].map(([text, names]) => `${[...names].sort().join('\n')}\n\n${text}\n`).join(`\n${'-'.repeat(80)}\n\n`)}`;
}
function report(metafile) {
  const [, main] = Object.entries(metafile.outputs).find(([file]) => file.endsWith('.js'));
  const sizes = {};
  for (const [file, { bytesInOutput }] of Object.entries(main.inputs)) {
    const name = packageOf(file)?.replace(`${modules}/`, '') ?? path.dirname(file);
    sizes[name] = (sizes[name] ?? 0) + bytesInOutput;
  }
  for (const [name, bytes] of Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(String(bytes).padStart(8), name);
}
