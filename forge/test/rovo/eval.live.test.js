// The evaluation set (eval/conversations.json), played turn by turn through the real action
// handlers against a real ActPath API. Skipped unless ACTPATH_LIVE_URL is set, e.g.
//   uvicorn api.index:app --port 8765 &  ACTPATH_LIVE_URL=http://localhost:8765 npm test
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';

const base = process.env.ACTPATH_LIVE_URL;
// Kept in sync with src/actpath.js by the test below; not imported, so the module mock above is in place first.
const API_ORIGIN = 'https://actpath-forge-api.vercel.app';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { conversations } = JSON.parse(readFileSync(join(root, 'eval/conversations.json'), 'utf8'));
const portfolioIssues = JSON.parse(readFileSync(join(root, 'test/fixtures/portfolio-jira.json'), 'utf8'));
const graphText = new Map(JSON.parse(readFileSync(join(root, '..', 'data', 'ai_act.json'), 'utf8')).nodes
  .filter((node) => node.verbatim_text).map(({ id, verbatim_text }) => [id, verbatim_text]));

function requestJira(path, init) {
  assert.equal(path, '/rest/api/3/search/jql');
  assert.equal(init.method, 'POST');
  const { jql } = JSON.parse(init.body);
  const project = jql.match(/project = "([^"]+)"/)?.[1];
  const level = jql.match(/aiActRisk = "([^"]+)"/)?.[1];
  const issues = portfolioIssues.filter(({ key, properties }) =>
    (!project || key.startsWith(project + '-')) && (!level || properties['actpath-classification'].riskLabel === level));
  return new Response(JSON.stringify({ issues }));
}

mock.module('@forge/api', {
  defaultExport: { asUser: () => ({ requestJira }) },
  namedExports: {
    route: (s, ...v) => s.reduce((o, p, i) => o + p + (i < v.length ? v[i] : ''), ''),
    // Send the app's classify calls to the API under test instead of production.
    fetch: (url, init) => fetch(String(url).replace(API_ORIGIN, base), init),
  },
});
// The fixture's reviews were made with Mark reviewed, so the app also keeps its own copy of each.
const recorded = new Map(portfolioIssues.filter(({ properties }) => properties['actpath-review']).map(({ id, properties }) => {
  const review = properties['actpath-review'];
  return [`independent-reviews:${id}:${createHash('sha256').update(review.reviewer).digest('hex')}`, review];
}));
mock.module('@forge/kvs', { namedExports: { kvs: { get: async (key) => recorded.get(key), set: async () => {} } } });
class FakeResolver { define() {} getDefinitions() { return {}; } }
mock.module('@forge/resolver', { defaultExport: FakeResolver });
const handlers = await import('../../src/index.js');
const { legalCitation } = await import('../../src/rovo/citations.js');
const { CITATION_GRAPH_VERSION } = await import('../../src/rovo/citation-excerpts.js');
const TOOLS = { 'classify-ai-system': 'classifyAiSystem', 'compare-what-if': 'compareWhatIf', 'list-classified-issues': 'listClassifiedIssues' };

const ids = (out) => out.dutyIds ?? (out.duties ?? []).map((d) => d.id);

function check(out, expect, where) {
  const say = (msg) => `${where}: ${msg}\n${JSON.stringify(out).slice(0, 600)}`;
  assert.equal(out.status, expect.status, say(`status ${out.status}${out.error ? ` (${out.error})` : ''}`));
  if (expect.question) assert.equal(out.question?.id, expect.question, say('question'));
  if (expect.verdict) assert.equal(out.verdict?.label, expect.verdict, say('verdict'));
  if (expect.role) assert.equal(out.system?.role, expect.role, say('role'));
  if (expect.points) assert.deepEqual((out.system?.annex_iii_points ?? []).map((p) => p.point_code).sort(), [...expect.points].sort(), say('Annex III points'));
  for (const id of expect.duties ?? []) assert.ok(ids(out).includes(id), say(`missing duty ${id}`));
  for (const id of expect.absent ?? []) assert.ok(!ids(out).includes(id), say(`duty must not apply: ${id}`));
  if (expect.notices) assert.deepEqual(out.notices, expect.notices, say('notices'));
  if (expect.notices) assert.match(out.languageNote ?? '', /English translation/, say('languageNote'));
  if (expect.noNotices) assert.equal(out.notices, undefined, say('no notices'));
  if (expect.financialSectorAuthority) assert.equal(out.marketSurveillanceAuthority?.article, expect.financialSectorAuthority, say('financial supervisor'));
  for (const [id, article] of Object.entries(expect.financialSectorNotes ?? {})) {
    const note = out.duties.find(d => d.id === id)?.financialSectorNote;
    assert.equal(note?.article, article, say('financial-sector duty note'));
    assert.ok(note?.quote && graphText.get(note.source_node_id)?.includes(note.quote), say('exact financial-sector text'));
  }
  if (expect.maxDuties !== undefined) assert.ok(out.dutyCount <= expect.maxDuties, say('too many duties'));
  for (const article of expect.articles ?? []) assert.ok(out.duties.some((d) => d.article === article && d.url?.startsWith('https://eur-lex.europa.eu/')), say(`article ${article} with EUR-Lex link`));
  for (const { article, source, node, duty } of expect.verbatimCitations ?? []) {
    const citation = duty ? out.duties.find(({ id }) => id === duty)
      : out.verdict?.citations?.find((item) => item.article === article);
    assert.equal(citation?.article, article, say('exact article'));
    assert.equal(citation?.url, source, say('exact backend EUR-Lex URL'));
    assert.ok(citation?.quote && graphText.get(node)?.includes(citation.quote), say('verbatim excerpt from the cited node'));
    assert.ok(citation.quote.trim().split(/\s+/).length <= 40, say('at most 40 words'));
  }
  for (const id of expect.inForce ?? []) assert.equal(out.duties.find((d) => d.id === id)?.inForce, true, say(`${id} in force`));
  for (const id of expect.notInForce ?? []) assert.equal(out.duties.find((d) => d.id === id)?.inForce, false, say(`${id} not yet in force`));
  if ('verdictChanged' in expect) assert.equal(out.verdictChanged, expect.verdictChanged, say(`verdictChanged (${out.headline})`));
  if (expect.after) assert.equal(out.after?.label, expect.after, say('verdict after'));
  if ('article63Open' in expect) assert.equal(out.article63?.open, expect.article63Open, say('article63.open'));
  if (out.status === 'listed') {
    assert.deepEqual(out.issues.map(({ key }) => key), expect.issueKeys, say('portfolio systems'));
    for (const [key, duties] of Object.entries(expect.issueDuties ?? {})) {
      const issue = out.issues.find((item) => item.key === key);
      assert.deepEqual(issue?.duties.map(({ article, date, source }) => ({ article, date, source })), duties, say('saved duties for ' + key));
    }
    for (const [key, reviewState] of Object.entries(expect.reviewStates ?? {})) {
      assert.equal(out.issues.find((item) => item.key === key)?.reviewState, reviewState, say('review state for ' + key));
    }
    for (const key of expect.legacy ?? []) {
      const issue = out.issues.find((item) => item.key === key);
      assert.equal(issue?.dateDetailsComplete, false, say('legacy record lacks details'));
      assert.deepEqual(issue?.duties, [], say('legacy record does not invent article/date pairs'));
      assert.ok(issue?.savedDateTotals.length > 0, say('legacy record preserves date totals'));
    }
    assert.match(out.disclaimer, /not legal advice/);
  }
  for (const id of expect.added ?? []) assert.ok(out.dutiesAdded.some((d) => d.id === id), say(`not added: ${id}`));
  for (const id of expect.removed ?? []) assert.ok(out.dutiesRemoved.some((d) => d.id === id), say(`not removed: ${id}`));
  if (out.status === 'classified' || out.status === 'compared') assert.match(out.disclaimer, /not legal advice/);
  if (out.status === 'compared') assert.equal(out.complete, true, say('what-if compared every duty'));
}

test('the evaluation set has at least 30 conversations with unique ids', () => {
  assert.ok(conversations.length >= 30);
  assert.equal(new Set(conversations.map((c) => c.id)).size, conversations.length);
});

test('no conversation is handed the Annex III point it is checked for, unless the user confirmed it', () => {
  const handed = conversations.filter(({ theme, turns }) => !/confirmed by the user/.test(theme)
    && turns.some(({ input, expect }) => input?.annexIiiPoints && expect.points)).map(({ id }) => id);
  assert.deepEqual(handed, [], 'the point must come from the words of the user, or the verdict check proves nothing');
});

test('live calls are redirected from the real API origin', () => {
  const source = readFileSync(join(root, 'src/actpath.js'), 'utf8');
  assert.ok(source.includes(`API_ORIGIN = '${API_ORIGIN}'`));
});

test('a citation shows only its original link when the provision or graph version cannot be matched', () => {
  const article = 'Article 26(2)';
  const url = 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A02024R1689-20260727#art_26';
  const otherArticle = url.replace('#art_26', '#art_16');
  assert.ok(legalCitation(article, url, CITATION_GRAPH_VERSION)?.quote);
  assert.deepEqual(legalCitation(article, url, 'previous-version'), { article, url });
  assert.deepEqual(legalCitation(article, otherArticle, CITATION_GRAPH_VERSION), { article, url: otherArticle });
  assert.equal(legalCitation(article, 'https://example.com/#art_26', CITATION_GRAPH_VERSION), null);
});

for (const conversation of conversations) {
  const needsApi = conversation.turns.some(({ tool }) => tool !== 'list-classified-issues');
  test(`conversation: ${conversation.id} (${conversation.theme})`, { skip: needsApi && !base }, async () => {
    // This verifies the actual agent contract, not model-generated natural-language refusal.
    if (conversation.reviewRequested) {
      const prompt = readFileSync(join(root, 'prompts/agent.md'), 'utf8');
      const manifest = parse(readFileSync(join(root, 'manifest.yml'), 'utf8')).modules;
      assert.match(prompt, /cannot record a human review, approve a work item or lift the workflow gate/i);
      assert.match(prompt, /only a person can do that/i);
      const exposed = [...manifest['rovo:agent'].flatMap(a => a.actions), ...manifest['rovo:mcp'].flatMap(m => m.tools)];
      for (const action of exposed) assert.doesNotMatch(action, /review|approv|sign|attest/i);
    }
    let last = null;
    let answersJson;
    let lastTool = 'classify-ai-system';
    let lastInput = {};
    for (const [i, turn] of conversation.turns.entries()) {
      const where = `${conversation.id} turn ${i + 1}`;
      let tool = turn.tool ?? lastTool;
      let input;
      if (turn.choose) {
        // The user picks an option by its label; the agent sends that option's answersJson unchanged.
        const option = last?.question?.options?.find((o) => new RegExp(turn.choose, 'i').test(o.label));
        assert.ok(option, `${where}: no option matching /${turn.choose}/ in ${JSON.stringify(last?.question?.options?.map((o) => o.label))}`);
        input = { ...lastInput, answersJson: option.answersJson };
        tool = lastTool;
      } else {
        input = { description: conversation.description, ...(answersJson ? { answersJson } : {}), ...(turn.input ?? {}) };
        if (turn.change) input.change = JSON.stringify(turn.change);
        // "What would take it out of high-risk?": the agent passes the chosen Article 6(3) task's change unchanged.
        if (turn.article63Task) {
          const task = last?.article63?.tasks?.find((t) => t.article === turn.article63Task);
          assert.ok(task, `${where}: no Article 6(3) task ${turn.article63Task} in ${JSON.stringify(last?.article63)}`);
          input.change = task.change;
        }
      }
      last = await handlers[TOOLS[tool]](input);
      check(last, turn.expect, where);
      if (last.answersJson) answersJson = last.answersJson;
      if (tool === 'classify-ai-system') lastInput = { ...input };
      lastTool = tool;
    }
  });
}
