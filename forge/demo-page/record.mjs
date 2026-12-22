// Runs the example tickets and the example backlog through the app and an ActPath service, and checks every answer against
// `expect` in tickets.js and backlog.js. Saves the answers to the tickets in saved-answers.json, for the first screen and
// for when the service does not reply. The backlog has no saved answers: the X-ray is always live.
// usage: node demo-page/record.mjs [service address] [--check]   (from forge/; --check saves nothing)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { here, importBundled } from './bundle.mjs';

const args = process.argv.slice(2);
const service = args.find((arg) => !arg.startsWith('--')) ?? 'https://actpath-forge-api.vercel.app';
const answers = [];
const BUSY_WAIT_MS = 3000;
const { fetch: ask } = globalThis;
globalThis.fetch = async (address, init) => {
  let response = await ask(new URL(address, service), init);
  while (response.status === 429) {
    await new Promise((resolve) => { setTimeout(resolve, BUSY_WAIT_MS); });
    response = await ask(new URL(address, service), init);
  }
  const text = await response.text();
  if (response.ok) answers.push({ request: JSON.parse(init.body), response: JSON.parse(text) });
  return new Response(text, { status: response.status });
};

const { runBacklog, runExamples } = await importBundled('record.jsx');
const lines = await runExamples();
const toSave = [...answers];
lines.push(...await runBacklog());
for (const { name, ok, found } of lines) console.log(ok ? 'ok   ' : 'WRONG', name, JSON.stringify(found));
const wrong = lines.filter(({ ok }) => !ok).length;
console.log(`${lines.length - wrong} of ${lines.length} answers from ${service} are as expected.`);
if (wrong) process.exit(1);
if (!args.includes('--check')) {
  writeFileSync(path.join(here, 'saved-answers.json'), `${JSON.stringify({ on: new Date().toISOString().slice(0, 10), answers: toSave }, null, 1)}\n`);
  console.log(`Saved ${toSave.length} answers. Run node demo-page/build.mjs to put them in the page.`);
}
