// Test the text boundary, not the classifier's legal judgment. A mocked API
// returns a question so none of these fixtures asserts a fabricated verdict.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { route } from './support/forge-api-mock.js';

const { question } = JSON.parse(readFileSync(new URL('./fixtures/needs-input-role.json', import.meta.url)));
const pageId = '5728';
const context = { extension: { content: { id: pageId } } };
let reads, sent, page, status;
mock.module('@forge/api', {
  defaultExport: {
    asUser: () => ({ requestConfluence: async (path, init) => {
      reads.push([init?.method ?? 'GET', path]);
      return Response.json(page, { status });
    } }),
  },
  namedExports: { route, fetch: async (_url, init) => {
    sent.push(JSON.parse(init.body).description);
    return Response.json({ status: 'needs_input', question });
  } },
});
mock.module('@forge/kvs', { namedExports: { kvs: { get: async () => undefined } } });
mock.module('@forge/resolver', { defaultExport: class {
  definitions = {};
  define(key, fn) { this.definitions[key] = fn; }
  getDefinitions() { return this.definitions; }
} });
const { setClassifyCache } = await import('../src/actpath.js');
const { resolver, classifyConfluencePage, compareWhatIf, exportObligationsChecklist } = await import('../src/index.js');
setClassifyCache(null);

beforeEach(() => {
  reads = [];
  sent = [];
  status = 200;
  page = { id: pageId, title: 'Glacier notebook', status: 'current', body: { storage: { value: '' } } };
});
const panel = (payload = {}) => resolver.classifyPage({ context, payload });

test('excerpt and expand retain local prose; an included page is not fetched or inferred from its name', async () => {
  page.body.storage.value = [
    '<ac:structured-macro ac:name="excerpt"><ac:rich-text-body><p>AI maps glacier retreat.</p></ac:rich-text-body></ac:structured-macro>',
    '<ac:structured-macro ac:name="include"><ac:parameter ac:name=""><ri:page ri:content-title="Private expedition log"/></ac:parameter></ac:structured-macro>',
    '<ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Known limits</ac:parameter>',
    '<ac:rich-text-body><p>Clouds &amp; snow obscure the sensor.</p></ac:rich-text-body></ac:structured-macro>',
  ].join('');
  const out = await panel();
  assert.equal(out.ok, true, out.error);
  assert.deepEqual(reads, [['GET', '/wiki/api/v2/pages/5728?body-format=storage']]);
  assert.deepEqual(sent, ['Glacier notebook\n\nAI maps glacier retreat.\nKnown limits\nClouds & snow obscure the sensor.']);
});

test('table headings, cells and row boundaries survive on the classify request', async () => {
  page.body.storage.value = '<table><tbody><tr><th>AI input</th><th>Output</th></tr>'
    + '<tr><td>Satellite frames</td><td>Ice &amp; water masks</td></tr></tbody></table>';
  const out = await panel();
  assert.equal(out.ok, true, out.error);
  assert.deepEqual(sent, ['Glacier notebook\n\nAI input | Output |\nSatellite frames | Ice & water masks |']);
});

test('an attachment alone cannot be checked by forcing the panel or asking Rovo to check the title', async () => {
  page.title = 'AI sensor prototype';
  page.body.storage.value = '<ac:image><ri:attachment ri:filename="private-contacts.png"/></ac:image>';
  const out = await panel({ force: true });
  assert.equal(out.code, 'empty_input');
  assert.equal(out.retryable, false);
  const agent = await classifyConfluencePage({ pageId });
  assert.equal(agent.status, 'error');
  assert.match(agent.error, /description/);
  assert.deepEqual(sent, []);
  assert.ok(reads.every(([, path]) => path.endsWith('?body-format=storage')));
});

test('a very long page is flattened before the combined title and body are clipped', async () => {
  const block = 'AI maps the glacier. ';
  page.body.storage.value = '<p>' + block.repeat(2500) + 'This tail must not leave the page.</p>';
  const out = await panel();
  assert.equal(out.ok, true, out.error);
  assert.deepEqual(sent, [('Glacier notebook\n\n' + block.repeat(2500)).slice(0, 9000) + '…']);
  assert.equal(out.request.description, sent[0]);
});

test('a draft-only response never sends unpublished text, even when the caller tries to force a check', async () => {
  page.status = 'draft';
  page.body.storage.value = '<p>AI should not see my unpublished ice-core notes.</p>';
  const out = await panel({ force: true });
  assert.equal(out.ok, false);
  assert.match(out.error, /draft/i);
  assert.equal(out.retryable, false);
  assert.deepEqual(reads, [['GET', '/wiki/api/v2/pages/5728?body-format=storage']]);
  assert.deepEqual(sent, []);
});

for (const [http, code, retryable, hint] of [
  [403, 'forbidden', false, /access/i],
  [404, 'not_found', false, /access/i],
  [503, 'site_error', true, /try again/i],
]) {
  test(`Confluence HTTP ${http}: the panel shows a safe, actionable error and retry policy`, async () => {
    status = http;
    page = { message: 'Hidden design page: internal trace' };
    const out = await panel();
    assert.equal(out.code, code);
    assert.equal(out.retryable, retryable);
    assert.match(out.error, hint);
    assert.doesNotMatch(out.error, /HTTP|internal trace|Hidden design/);
    assert.deepEqual(sent, []);
    assert.equal(reads.length, 1);
  });
}

// Evidence, not an AI system: Annex IV technical documentation (Art. 11(1))
// and the fundamental rights impact assessment (Art. 27(1)).
for (const [prefix, code] of [['AI Act dossier: ', 'dossier_page'], ['AI Act FRIA: ', 'fria_page']]) {
  test(`force cannot classify a ${code} even when the body contains an AI description`, async () => {
    page.title = prefix + page.title;
    page.body.storage.value = '<p>AI maps glacier retreat.</p>';
    const out = await panel({ force: true });
    assert.equal(out.code, code);
    assert.equal(out.retryable, false);
    assert.deepEqual(sent, []);
  });
}

test('generated dossiers cannot re-enter Rovo through classification, what-if or checklist export', async () => {
  page.title = 'AI Act dossier: Glacier notebook';
  page.body.storage.value = '<p>AI maps glacier retreat.</p>';
  for (const action of [classifyConfluencePage, compareWhatIf, exportObligationsChecklist]) {
    const out = await action({ pageId, change: '{"role":"provider"}' });
    assert.equal(out.status, 'error', action.name);
    assert.match(out.error, /dossier/i, action.name);
  }
  assert.deepEqual(sent, []);
  assert.equal(reads.length, 3);
});

test('a normal design page referring to an evidence title is still checked', async () => {
  page.title = 'Design before the AI Act dossier: Glacier notebook';
  page.body.storage.value = '<p>AI flags meltwater channels. See AI Act FRIA: Glacier notebook.</p>';
  const out = await panel();
  assert.equal(out.ok, true, out.error);
  assert.deepEqual(sent, [page.title + '\n\nAI flags meltwater channels. See AI Act FRIA: Glacier notebook.']);
});
