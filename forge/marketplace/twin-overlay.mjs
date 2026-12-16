// Modify only a disposable copy of the Forge directory, never the judged app.
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';

const appId = /^ari:cloud:ecosystem::app\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function overlayTwin(directory, listingId) {
  const root = resolve(directory);
  const manifestPath = join(root, 'manifest.yml');
  const modePath = join(root, 'src/engine/mode.js');
  const doc = parseDocument(await readFile(manifestPath, 'utf8'));
  if (doc.errors.length) throw new Error('Invalid source manifest');
  const judgedId = doc.getIn(['app', 'id']);
  if (!appId.test(listingId ?? '') || listingId === judgedId) {
    throw new Error('The listing twin needs a valid app ID distinct from the judged app ID.');
  }
  if (root === resolve(fileURLToPath(new URL('..', import.meta.url)))) {
    throw new Error('Apply the twin overlay to a temporary copy, not the source checkout.');
  }
  // The graph connector schema documents both icons as strings:
  // https://developer.atlassian.com/platform/forge/manifest-reference/modules/teamwork-graph-connector/
  // Use the same hosted resource reference syntax as the judged app's other
  // modules. Offline schema validation accepts it; rendering and eligibility
  // still need confirmation in the listing twin's real Forge environment.
  const icon = 'resource:icons;actpath.svg';
  const connectors = doc.getIn(['modules', 'graph:connector'], true);
  for (const connector of connectors?.items ?? []) {
    connector.setIn(['icons', 'light'], icon);
    connector.setIn(['icons', 'dark'], icon);
  }

  doc.setIn(['app', 'id'], listingId);
  doc.deleteIn(['permissions', 'external']);
  doc.deleteIn(['modules', 'webtrigger']);
  const functions = doc.getIn(['modules', 'function'], true);
  const evidenceIndex = functions.items.findIndex((fn) => fn.get('key') === 'evidence-download-fn');
  if (evidenceIndex < 0) throw new Error('Missing judged evidence download function');
  functions.delete(evidenceIndex);
  doc.setIn(['app', 'runtime', 'memoryMB'], 1024);
  doc.setIn(['app', 'package', 'extraFiles'], ['engine/build/**']);

  // Check that mode.js is present before writing either file.
  await readFile(modePath, 'utf8');
  await writeFile(manifestPath, String(doc));
  await writeFile(modePath, "export const ENGINE_MODE = 'local';\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [directory, listingId] = process.argv.slice(2);
  if (!directory) throw new Error('Usage: node marketplace/twin-overlay.mjs <temporary-forge-directory> <listing-app-id>');
  await overlayTwin(directory, listingId);
}
