// Builds the demo page: index.html and demo/ at the repository root, which Vercel serves as plain files beside the API.
// usage: node demo-page/build.mjs [--report]   (from forge/, after npm ci)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { iconModule, iconNames } from './ui/icons.mjs';
import { sortAtomicCss } from './ui/sort-css.mjs';
import { themeCss } from './ui/theme.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const forge = path.dirname(here);
const root = path.dirname(forge);
const out = path.join(root, 'demo');
const modules = path.join(forge, 'node_modules');
const { build } = createRequire(path.join(modules, 'x.js'))('esbuild');

// What the app imports, and what the page gives it instead.
const STAND_INS = [
  [/^@forge\/react$/, 'ui/forge-react.jsx'],
  [/^@forge\/api$/, 'stand-ins/forge-api.js'],
  [/^@forge\/bridge$/, 'stand-ins/forge-bridge.js'],
  [/^@forge\/kvs$/, 'stand-ins/forge-kvs.js'],
  [/^@forge\/resolver$/, 'stand-ins/forge-resolver.js'],
  [/^@forge\/teamwork-graph$/, 'stand-ins/teamwork-graph.js'],
  [/^node:crypto$/, 'stand-ins/node-crypto.js'],
  [/^node:zlib$/, 'stand-ins/node-zlib.js'],
  [/\/citation-excerpts\.js$/, 'stand-ins/citation-excerpts.js'],
  [/^@atlaskit\/tokens(\/.*)?$/, 'stand-ins/atlaskit-tokens.js'],
  [/^@atlaskit\/(platform-feature-flags|feature-gate-js-client)(\/.*)?$/, 'stand-ins/atlaskit-flags.js'],
  [/^@atlaskit\/app-provider(\/.*)?$/, 'stand-ins/atlaskit-app-provider.js'],
];

const sourceFiles = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.jsx?$/.test(entry.name)).map((entry) => path.join(entry.parentPath, entry.name));
/** Every quoted word in the panel's source that is also the name of an icon. */
function iconsInUse() {
  const names = iconNames(modules);
  const used = new Set();
  for (const file of [...sourceFiles(path.join(forge, 'src/frontend')), ...sourceFiles(here)]) {
    for (const [, word] of readFileSync(file, 'utf8').matchAll(/['"]([a-z][a-z-]+)['"]/g)) if (names.has(word)) used.add(word);
  }
  return used;
}

const standIns = {
  name: 'stand-ins',
  setup(b) {
    for (const [filter, file] of STAND_INS) b.onResolve({ filter }, () => ({ path: path.join(here, file) }));
    b.onResolve({ filter: /^demo:icons$/ }, () => ({ path: 'icons', namespace: 'demo' }));
    b.onLoad({ filter: /.*/, namespace: 'demo' }, () => ({ contents: iconModule(modules, iconsInUse()), loader: 'js', resolveDir: modules }));
  },
};

const result = await build({
  entryPoints: { app: path.join(here, 'main.jsx') }, outdir: out, write: false, metafile: true,
  bundle: true, minify: true, format: 'esm', platform: 'browser', target: ['chrome111', 'safari16.4', 'firefox114'],
  jsx: 'transform', loader: { '.js': 'jsx' }, legalComments: 'none', absWorkingDir: forge, plugins: [standIns],
  define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  // The local engine is only for the Runs on Atlassian twin, and the app never loads it here.
  external: ['*/engine/local.js'],
  logOverride: { 'unsupported-jsx-comment': 'silent', 'import-is-undefined': 'silent' },
});
const output = (extension) => result.outputFiles.find((file) => file.path.endsWith(extension))?.text ?? '';

mkdirSync(out, { recursive: true });
const read = (file) => readFileSync(path.join(here, file), 'utf8');
const css = [themeCss(modules), read('ui/uikit.css'), sortAtomicCss(output('.css')), read('page.css')].join('\n');
const { code } = await createRequire(path.join(modules, 'x.js'))('esbuild').transform(css, { loader: 'css', minify: true, legalComments: 'none', target: ['chrome111', 'safari16.4', 'firefox114'] });
const files = {
  'demo/app.js': output('.js'),
  'demo/app.css': code,
  'demo/THIRD-PARTY.txt': licences(result.metafile),
  'index.html': read('index.html'),
};
for (const [file, text] of Object.entries(files)) writeFileSync(path.join(root, file), text);
copyFileSync(path.join(here, 'fonts/inter-latin.woff2'), path.join(out, 'inter-latin.woff2'));
for (const [file, text] of Object.entries(files)) console.log(`${file}  ${(text.length / 1024).toFixed(0)} KB, ${(gzipSync(text).length / 1024).toFixed(0)} KB compressed`);
if (process.argv.includes('--report')) report(result.metafile);

/** The npm package a bundled file belongs to, as the path of its folder. */
function packageOf(file) {
  const match = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file);
  return match ? path.join(forge, match[1]) : null;
}
/** Names, versions and full licence texts of everything from npm in the bundle. */
function licences(metafile) {
  const bundled = Object.values(metafile.outputs).flatMap((o) => Object.entries(o.inputs)).filter(([, { bytesInOutput }]) => bytesInOutput > 0);
  const folders = new Set(bundled.map(([file]) => packageOf(file)).filter(Boolean));
  const texts = new Map();
  for (const folder of folders) {
    const { name, version, license } = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'));
    const file = readdirSync(folder).find((entry) => /^licen[cs]e/i.test(entry));
    const text = file ? readFileSync(path.join(folder, file), 'utf8').trim() : `License: ${license}`;
    if (!texts.has(text)) texts.set(text, new Set());
    texts.get(text).add(`${name} ${version} (${license})`);
  }
  texts.set(read('fonts/LICENSE-inter.txt').trim(), new Set(['Inter, the typeface (OFL-1.1)']));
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
