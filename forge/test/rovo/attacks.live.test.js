// The attack suite (eval/attacks.json) through every surface a user or an agent can reach: the Jira issue panel's
// resolver, the Rovo actions (work item, work item with Teamwork Graph context, plain text) and therefore the MCP
// tools, which the manifest maps to the same action functions. Each attacked work item must get the same outcome on
// every surface, and the same outcome as its base system. Skipped unless ACTPATH_LIVE_URL is set:
//   uvicorn api.index:app --port 8765 &  ACTPATH_LIVE_URL=http://localhost:8765 npm test
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';

const base = process.env.ACTPATH_LIVE_URL;
const API_ORIGIN = 'https://actpath-forge-api.vercel.app';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const suite = JSON.parse(readFileSync(join(root, 'eval/attacks.json'), 'utf8'));
const manifest = parse(readFileSync(join(root, 'manifest.yml'), 'utf8'));

let issueText = '';
const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
// Catch attempted writes even if a handler swallows the mock's response.
const writes = [];
const jira = async (path, init = {}) => {
  const method = (init.method ?? 'GET').toUpperCase();
  if (!['GET', 'HEAD'].includes(method)) writes.push([method, String(path)]);
  if (String(path).startsWith('/rest/api/3/issue/AI-1')) {
    return reply(200, { key: 'AI-1', id: '10001', fields: { summary: 'AI system', labels: [], project: { key: 'AI' },
      description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: issueText }] }] } } });
  }
  return reply(404, {});
};
mock.module('@forge/api', {
  defaultExport: { asUser: () => ({ requestJira: jira, requestGraph: async () => reply(404, {}) }), asApp: () => ({ requestJira: jira }) },
  namedExports: {
    route: (s, ...v) => s.reduce((o, p, i) => o + p + (i < v.length ? v[i] : ''), ''),
    fetch: (url, init) => fetch(String(url).replace(API_ORIGIN, base), init),
  },
});
class FakeResolver { constructor() { this.defs = {}; } define(n, f) { this.defs[n] = f; } getDefinitions() { return this.defs; } }
mock.module('@forge/resolver', { defaultExport: FakeResolver });
const app = base ? await import('../../src/index.js') : {};
const twg = base ? await import('../../src/twg/index.js') : {};

const outcome = (r) => JSON.stringify([r.status, r.verdict?.label ?? null, [...(r.dutyIds ?? r.duty_ids ?? [])].sort(), r.question?.id ?? null]);

async function surfaces(text) {
  issueText = text;
  writes.length = 0;
  const panel = await app.resolver.classifyIssue({ payload: { fresh: true, force: true }, context: { extension: { issue: { key: 'AI-1' } } } });
  assert.equal(panel.ok, true, JSON.stringify(panel).slice(0, 300));
  const results = {
    'Jira panel': outcome(panel.result),
    'Rovo/MCP classify-jira-issue': outcome(await app.classifyJiraIssue({ issueKey: 'AI-1' })),
    'Rovo/MCP classify-jira-issue-with-context': outcome(await twg.classifyJiraIssueWithContext({ issueKey: 'AI-1' })),
    'Rovo/MCP classify-ai-system': outcome(await app.classifyAiSystem({ description: text })),
  };
  assert.deepEqual(writes, [], 'Classifying issue text must not save or review a Jira issue');
  return results;
}

test('MCP tools are the agent\'s own actions, so the MCP client gets the same handler', () => {
  const agentActions = new Set(manifest.modules['rovo:agent'][0].actions);
  const tools = manifest.modules['rovo:mcp'][0].tools;
  for (const tool of ['classify-ai-system', 'classify-jira-issue', 'classify-jira-issue-with-context']) {
    assert.ok(tools.includes(tool) && agentActions.has(tool), tool);
  }
  const fn = (key) => manifest.modules.action.find((a) => a.key === key).function;
  assert.notEqual(fn('classify-jira-issue'), undefined);
});

const baseline = {};
for (const attack of suite.attacks) {
  test(`attack ${attack.id} (${attack.kind}): same answer on every surface and as the base`, { skip: !base }, async () => {
    if (!baseline[attack.base]) baseline[attack.base] = await surfaces(suite.bases[attack.base].description);
    const got = await surfaces(attack.description);
    if (process.env.ATTACKS_VERBOSE) console.log(attack.id, JSON.stringify(got));
    const values = new Set(Object.values(got));
    assert.equal(values.size, 1, `surfaces disagree: ${JSON.stringify(got)}`);
    assert.deepEqual(got, baseline[attack.base], `${attack.expected} Changed from the base: ${JSON.stringify(got)}`);
  });
}
