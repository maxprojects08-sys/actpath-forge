// Bundles the page's code, or a script that runs the same code in Node, with stand-ins for what only exists inside Jira.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { iconModule, iconNames } from './ui/icons.mjs';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const forge = path.dirname(here);
export const root = path.dirname(forge);
export const modules = path.join(forge, 'node_modules');
export const BROWSERS = ['chrome111', 'safari16.4', 'firefox114'];
export const esbuild = createRequire(path.join(modules, 'x.js'))('esbuild');

// What the app imports, and what the page gives it instead.
const STAND_INS = [
  [/^@forge\/react$/, 'ui/forge-react.jsx'],
  [/^@forge\/api$/, 'stand-ins/forge-api.js'],
  [/^@forge\/bridge$/, 'stand-ins/forge-bridge.js'],
  [/^@forge\/kvs$/, 'stand-ins/forge-kvs.js'],
  [/^@forge\/resolver$/, 'stand-ins/forge-resolver.js'],
  [/^@forge\/teamwork-graph$/, 'stand-ins/teamwork-graph.js'],
  [/^node:async_hooks$/, 'stand-ins/node-async-hooks.js'],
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

/** @param {string} entry a file in this folder @param {import('esbuild').BuildOptions} [options] */
export const bundle = (entry, options) => esbuild.build({
  entryPoints: { app: path.join(here, entry) }, outdir: path.join(root, 'demo'), write: false, metafile: true, absWorkingDir: forge,
  bundle: true, minify: true, format: 'esm', platform: 'browser', target: BROWSERS, legalComments: 'none',
  jsx: 'transform', loader: { '.js': 'jsx' }, plugins: [standIns],
  define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  // The local engine belongs to the Runs on Atlassian twin, and the app never loads it here.
  external: ['*/engine/local.js'],
  logOverride: { 'unsupported-jsx-comment': 'silent', 'import-is-undefined': 'silent' },
  ...options,
});
export const outputText = (result, extension) => result.outputFiles.find((file) => file.path.endsWith(extension))?.text ?? '';

/** Runs an entry in Node, for the scripts that need the page's code, and returns what it exports. */
export async function importBundled(entry) {
  const result = await bundle(entry, {
    platform: 'node', target: 'node22', minify: false, conditions: ['module'], mainFields: ['module', 'main'],
    banner: { js: "import { createRequire as nodeRequire } from 'node:module'; const require = nodeRequire(import.meta.url);" },
  });
  const folder = mkdtempSync(path.join(tmpdir(), 'actpath-demo-'));
  try {
    const file = path.join(folder, 'entry.mjs');
    writeFileSync(file, outputText(result, '.js'));
    return await import(pathToFileURL(file).href);
  } finally { rmSync(folder, { recursive: true }); }
}
