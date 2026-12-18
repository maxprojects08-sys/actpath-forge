// Build-time only: stage the unmodified Python engine and pinned WASM runtime.
// This never calls Forge or Vercel. Run from any directory after npm ci and
// installing requirements-api.txt in the Python interpreter selected by PYTHON.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const forge = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(forge, '..');
const require = createRequire(import.meta.url);
const pyodide = dirname(require.resolve('pyodide'));
const relate = dirname(require.resolve('@relate/relate-wasm'));
const output = join(forge, 'engine/build');
const stage = join(forge, `engine/build-tmp-${process.pid}`);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const roots = ['pydantic', 'fastapi', 'tzdata'];
// Not available in the Pyodide lock; use the real, universal PyPI wheel rather
// than the spike's dummy multipart module. SHA-256 from PyPI 0.0.34 metadata.
const multipart = {
  file_name: 'python_multipart-0.0.34-py3-none-any.whl',
  sha256: 'ebacd224bd686eee2f9aa1066a657affe07435a185834e05e5235e2e59173e91',
  url: 'https://files.pythonhosted.org/packages/f5/0e/090c52b122d8ec5fa37942c1410fea9cf04ce98bca0c84dde7f0aa11594d/python_multipart-0.0.34-py3-none-any.whl',
};

async function copyTree(from, to) {
  await mkdir(to, { recursive: true });
  for (const entry of await readdir(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === '__pycache__') continue;
    if (entry.isDirectory()) await copyTree(join(from, entry.name), join(to, entry.name));
    else if (/\.(py|json)$/.test(entry.name)) await cp(join(from, entry.name), join(to, entry.name));
  }
}

function wheelClosure(lock) {
  const packages = new Map();
  function visit(name) {
    const key = name.toLowerCase().replaceAll('_', '-');
    if (packages.has(key)) return;
    const pkg = lock.packages[key];
    if (!pkg || !pkg.sha256 || !pkg.file_name.endsWith('.whl')) throw new Error(`Missing pinned wheel: ${name}`);
    packages.set(key, pkg);
    for (const dependency of pkg.depends) visit(dependency);
  }
  for (const name of roots) visit(name);
  return [...packages.values()];
}

async function checkedWheel(pkg, cdn, target) {
  // Reuse a verified local copy when available. Never trust just a filename.
  let bytes;
  for (const folder of [process.env.ACTPATH_WHEEL_CACHE, pyodide, join(output, 'pyodide')].filter(Boolean)) {
    const path = join(folder, pkg.file_name);
    if (existsSync(path)) {
      const candidate = await readFile(path);
      if (digest(candidate) === pkg.sha256) { bytes = candidate; break; }
    }
  }
  if (!bytes) {
    const response = await fetch(pkg.url || new URL(pkg.file_name, cdn));
    if (!response.ok) throw new Error(`Wheel download failed (${response.status}): ${pkg.file_name}`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (digest(bytes) !== pkg.sha256) throw new Error(`SHA-256 mismatch: ${pkg.file_name}`);
  await writeFile(join(target, pkg.file_name), bytes);
}

// The batched load plan must build exactly the graph the reference statements
// (build_graph.py, literals inlined) build: same internal ids and order, labels,
// properties with their value types, relationships, indexes and constraints.
async function verifyGraphPlan(relateDir, planFile, referenceFile) {
  const relateModule = await import(pathToFileURL(join(relateDir, 'relate.js')).href);
  relateModule.initSync({ module: await readFile(join(relateDir, 'relate_bg.wasm')) });
  const { dumpGraph } = await import(pathToFileURL(join(forge, 'engine/graph-dump.mjs')).href);
  const load = (steps) => {
    const db = new relateModule.RelateDb(false, 'hybrid-search');
    for (const [query, params] of steps) {
      const error = JSON.parse(db.execute(query, params ?? null)).error;
      if (error) throw new Error(`Graph load failed: ${error}`);
    }
    const dump = JSON.stringify(dumpGraph(db));
    db.free();
    return dump;
  };
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  const reference = JSON.parse(await readFile(referenceFile, 'utf8')).map((query) => [query, null]);
  if (load(plan.steps) !== load(reference)) throw new Error('Batched graph plan differs from the reference statements');
  console.log(`Graph plan verified: ${plan.steps.length} steps build the same graph as ${reference.length} statements`);
}

// Compile the wheels' Python (installed exactly as at run time) and the staged
// engine sources to unchecked-hash bytecode with the bundled interpreter. The
// site-packages bytecode ships as a zip that is unpacked after loadPackage;
// the engine sources get __pycache__ folders next to them.
async function compileBytecode(stageDir, wheels) {
  const indexURL = join(stageDir, 'pyodide') + '/';
  const { loadPyodide } = await import(pathToFileURL(join(indexURL, 'pyodide.mjs')).href);
  const py = await loadPyodide({ indexURL, packageBaseUrl: indexURL, packageCacheDir: indexURL });
  const quiet = { messageCallback: () => {} };
  await py.loadPackage(roots, quiet);
  await py.loadPackage(join(indexURL, multipart.file_name), quiet);
  py.FS.mkdirTree('/engine/py');
  py.FS.mount(py.FS.filesystems.NODEFS, { root: join(stageDir, 'py') }, '/engine/py');
  py.runPython(`
import compileall, io, os, py_compile, sysconfig, zipfile
site = sysconfig.get_paths()['purelib']
mode = py_compile.PycInvalidationMode.UNCHECKED_HASH
for folder in (site, '/engine/py'):
    if not compileall.compile_dir(folder, quiet=1, invalidation_mode=mode):
        raise RuntimeError('Bytecode compilation failed: ' + folder)
names = sorted(os.path.relpath(os.path.join(d, f), site)
               for d, _, files in os.walk(site) for f in files if f.endswith('.pyc'))
buffer = io.BytesIO()
with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
    for name in names:
        info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        with open(os.path.join(site, name), 'rb') as handle:
            archive.writestr(info, handle.read())
with open('/tmp/site-packages-pyc.zip', 'wb') as handle:
    handle.write(buffer.getvalue())
`);
  const file = 'site-packages-pyc.zip';
  const bytes = Buffer.from(py.FS.readFile('/tmp/site-packages-pyc.zip'));
  await writeFile(join(indexURL, file), bytes);
  console.log(`Bytecode compiled for ${wheels.length} wheels and the engine sources`);
  return { file, sha256: digest(bytes) };
}

await mkdir(stage, { recursive: false });
try {
  const runtime = join(stage, 'pyodide');
  await mkdir(runtime);
  for (const filename of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
    await cp(join(pyodide, filename), join(runtime, filename));
  }
  const version = JSON.parse(await readFile(join(pyodide, 'package.json'), 'utf8')).version;
  const lock = JSON.parse(await readFile(join(runtime, 'pyodide-lock.json'), 'utf8'));
  const wheels = [...wheelClosure(lock), multipart];
  await Promise.all(wheels.map(pkg => checkedWheel(pkg, `https://cdn.jsdelivr.net/pyodide/v${version}/full/`, runtime)));
  // Both runtimes are loaded from extraFiles, outside the Forge bundler. Pyodide
  // imports ws during initialization, so include its pinned resolved dependency.
  const ws = dirname(createRequire(join(pyodide, 'pyodide.js')).resolve('ws/package.json'));
  await mkdir(join(stage, 'node_modules'), { recursive: true });
  await cp(ws, join(stage, 'node_modules/ws'), { recursive: true });
  const relateDir = join(stage, 'relate');
  await mkdir(relateDir);
  for (const name of ['relate.js', 'relate_bg.wasm', 'package.json', 'snippets']) {
    await cp(join(relate, name), join(relateDir, name), { recursive: true });
  }
  const py = join(stage, 'py');
  await copyTree(join(repo, 'actpath'), join(py, 'actpath'));
  await copyTree(join(repo, 'api'), join(py, 'api'));
  await mkdir(join(py, 'scripts'), { recursive: true });
  for (const filename of ['__init__.py', 'build_graph.py']) {
    const source = join(repo, 'scripts', filename);
    if (existsSync(source)) await cp(source, join(py, 'scripts', filename));
    else if (filename === '__init__.py') await writeFile(join(py, 'scripts', filename), '');
    else throw new Error(`Missing engine source: ${source}`);
  }
  await copyTree(join(forge, 'engine/python'), py);
  // Native api.index discovers Relate's version via importlib.metadata.
  const metadata = join(py, 'relate_db-1.5.0.dist-info');
  await mkdir(metadata);
  await writeFile(join(metadata, 'METADATA'), 'Metadata-Version: 2.1\nName: relate-db\nVersion: 1.5.0\n');
  const data = join(py, 'data');
  await mkdir(data);
  for (const name of ['ai_act.json', 'ai_act.rl.sha256']) await cp(join(repo, 'data', name), join(data, name));
  const expected = (await readFile(join(data, 'ai_act.rl.sha256'), 'utf8')).trim().split(/\s+/)[0];
  const actual = digest(await readFile(join(repo, 'data/ai_act.rl')));
  if (actual !== expected) throw new Error('Committed native store SHA-256 does not match ai_act.rl.sha256');
  // This is a marker, not a native database. The Python adapter routes all reads
  // to the single WASM graph. The reference fingerprint identifies the exact
  // verified native source snapshot (not the bytes of a nonexistent WASM file).
  await writeFile(join(data, 'ai_act.local'), expected + '\n');
  const statements = join(stage, 'graph.json');
  const reference = join(stage, 'graph-reference.json');
  execFileSync(process.env.PYTHON || 'python', [join(forge, 'engine/export_graph.py'), statements, reference], { cwd: repo, stdio: 'inherit' });
  await verifyGraphPlan(relateDir, statements, reference);
  await rm(reference);
  const bytecode = await compileBytecode(stage, wheels);
  const manifest = { version: 2, pyodide: version, relate: '1.5.0', roots, multipart: multipart.file_name,
    nativeStoreSha256: expected, bytecode, graphSha256: digest(await readFile(statements)),
    sourceSha256: digest(await readFile(join(data, 'ai_act.json'))),
    wheels: Object.fromEntries(wheels.map(pkg => [pkg.file_name, pkg.sha256])) };
  await writeFile(join(stage, 'bundle.json'), JSON.stringify(manifest, null, 2) + '\n');
  await rm(output, { recursive: true, force: true });
  await rename(stage, output);
  console.log(`Local engine built: ${output} (${wheels.length} verified wheels; reference SHA-256 ${expected})`);
} catch (error) {
  await rm(stage, { recursive: true, force: true });
  throw error;
}
