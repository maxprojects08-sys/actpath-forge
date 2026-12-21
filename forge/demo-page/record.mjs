// Runs the example tickets through the app and an ActPath service, checks every answer against `expect` in tickets.js,
// and saves the answers in saved-answers.json, for the first screen and for when the service does not reply.
// usage: node demo-page/record.mjs [service address] [--check]   (from forge/; --check saves nothing)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { here, importBundled } from './bundle.mjs';

const args = process.argv.slice(2);
const service = args.find((arg) => !arg.startsWith('--')) ?? 'https://actpath-forge-api.vercel.app';
const answers = [];
const { fetch: ask } = globalThis;
globalThis.fetch = async (address, init) => {
  const response = await ask(new URL(address, service), init);
  const text = await response.text();
  if (response.ok) answers.push({ request: JSON.parse(init.body), response: JSON.parse(text) });
  return new Response(text, { status: response.status });
};

const { runExamples } = await importBundled('record.jsx');
const lines = await runExamples();
for (const { name, ok, found } of lines) console.log(ok ? 'ok   ' : 'WRONG', name, JSON.stringify(found));
const wrong = lines.filter(({ ok }) => !ok).length;
console.log(`${lines.length - wrong} of ${lines.length} answers from ${service} are as expected.`);
if (wrong) process.exit(1);
if (!args.includes('--check')) {
  writeFileSync(path.join(here, 'saved-answers.json'), `${JSON.stringify({ on: new Date().toISOString().slice(0, 10), answers }, null, 1)}\n`);
  console.log(`Saved ${answers.length} answers. Run node demo-page/build.mjs to put them in the page.`);
}
