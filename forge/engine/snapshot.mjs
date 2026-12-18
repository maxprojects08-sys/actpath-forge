// Build only, in a fresh process with no credentials, mounted files, wheels,
// user data or graph handles. Pyodide snapshots are tied to the pinned runtime.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

globalThis.fetch = () => { throw new Error('Offline snapshot build'); };
const root = process.argv[2];
const indexURL = join(root, 'pyodide') + '/';
const { loadPyodide } = await import(pathToFileURL(join(indexURL, 'pyodide.mjs')).href);
const py = await loadPyodide({ indexURL, packageBaseUrl: indexURL, packageCacheDir: indexURL, _makeSnapshot: true });
py.runPython('import importlib.metadata, asyncio, inspect, uuid, datetime, http, logging, pathlib, re, json');
writeFileSync(join(root, 'stdlib.gz'), gzipSync(py.makeMemorySnapshot()));
