import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { penaltyFor } from '../src/legal/penalties.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const json = (file) => JSON.parse(read(file));
const root = 'README.md';
const forge = 'forge/README.md';
const bonus = 'forge/docs/BONUS-EVIDENCE.md';
const guard = 'forge/docs/AGENT_GUARDRAILS.md';
const examples = json('evaluations/commission_blind_all.json');
const legal = () => json('forge/eval/legal-audit.json').cases.length;
const attacks = () => json('forge/eval/attacks.json').attacks.length;
const conversations = () => json('forge/eval/conversations.json').conversations.length;
const graph = json('data/ai_act.json');
const manifest = parse(read('forge/manifest.yml'));
const architecture = 'forge/docs/ARCHITECTURE.md';
const devpost = 'forge/docs/drafts/DEVPOST-SECTIONS.md';
const parity = json('evaluations/exhaustive_parity.json');
const variants = json('evaluations/scale_eval/metamorphic_variants.manifest.json');
const rerun = () => /gives\s+(\d+)\/(\d+) intake/.exec(read('evaluations/TEST_COUNT.md')).slice(1).map(number);
const number = (value) => Number(value.replaceAll(',', ''));
const ratio = (count) => [count(), count()];
const exampleCount = (field) => examples.cases.filter((item) => item[field]).length;

function firstPass(label, scoreFile) {
  const pattern = new RegExp(`Sealed ${label} set, (\\d+) cases[^\\n]*?\\*\\*(\\d+)\\/(\\d+)[^\\n]*?\\*\\*, (\\d+) false PROHIBITED`);
  const match = pattern.exec(read('evaluations/intake_understanding.md'));
  assert.ok(match, `Missing first-pass evidence for ${label}`);
  const [, listed, understood, tested, falseProhibited] = match.map((v, i) => i ? number(v) : v);
  const score = json(scoreFile);
  assert.equal(listed, tested);
  assert.equal(tested, score.overall.total);
  return { understood, tested, falseProhibited };
}

const blind = () => firstPass('blind', 'evaluations/intake_blind_120_score.json');
const holdout = () => firstPass('holdout', 'evaluations/intake_holdout2_200_score.json');

const CLAIMS = [
  ['Commission examples', root, /guideline examples, blind\*\* \| (\d+) examples/, () => [examples.cases.length]],
  ['Commission confirmed result', root, /\*\*(\d+)\/(\d+)\*\* right risk level/, () => [exampleCount('confirmed_match'), examples.cases.length]],
  ['Commission precise points', root, /\*\*(\d+)\/(\d+)\*\* right Article 5 point, Annex III point or Annex I product route/, () => {
    const points = examples.cases.filter((item) => item.confirmed_point_match !== null);
    return [points.filter((item) => item.confirmed_point_match).length, points.length];
  }],
  ['Commission free text', root, /own free text: (\d+)\/(\d+) right level/, () => [exampleCount('intake_match'), examples.cases.length]],
  ['Commission questions', root, /on (\d+) of them ActPath asks/, () => [exampleCount('asked')]],
  ['Sealed blind first pass', root, /sealed before tuning: \*\*(\d+)\/(\d+)\*\*/, () => [blind().understood, blind().tested]],
  ['Sealed holdout first pass', root, /and \*\*(\d+)\/(\d+)\*\* descriptions understood/, () => [holdout().understood, holdout().tested]],
  ['Sealed false prohibited', root, /\*\*(\d+) harmless uses read as prohibited\*\*/, () => [blind().falseProhibited + holdout().falseProhibited]],
  ['Legal audit size and result', root, /Legal audit\*\* \| (\d+) systems[^\n]*?\*\*(\d+)\/(\d+)\*\*/, () => [legal(), ...ratio(legal)]],
  ['Rovo size and result', root, /Rovo agent conversations\*\* \| (\d+) multi-turn[^\n]*?\*\*(\d+)\/(\d+)\*\*/, () => [conversations(), ...ratio(conversations)]],
  ['Attacks in root README', root, /Attacks\*\* \| (\d+) prompt-injection/, () => [attacks()]],
  ['Rovo evaluation in Forge README', forge, /(\d+)-conversation eval/, () => [conversations()]],
  ['Commission examples in bonus notes', bonus, /(\d+) Commission guideline examples run blind/, () => [examples.cases.length]],
  ['Legal audit in bonus notes', bonus, /(\d+)-case legal audit/, () => [legal()]],
  ['Rovo in bonus notes', bonus, /(\d+) agent conversations/, () => [conversations()]],
  ['Attacks in bonus notes', bonus, /and (\d+) attacks/, () => [attacks()]],
  ['Backend adversarial result', bonus, /Backend classifier[^\n]*?\| (\d+)\/(\d+) unchanged/, () => ratio(attacks)],
  ['Forge adversarial result', bonus, /Jira panel resolver[^\n]*?\| (\d+)\/(\d+) unchanged/, () => ratio(attacks)],
  ['Graph node count', guard, /\(([\d,]+) nodes, each with an exact source citation\)/, () => [graph.nodes.length]],
  ['Guardrail attack count', guard, /(\d+) attacks in `eval\/attacks.json`/, () => [attacks()]],

  ['Architecture graph size', architecture, /\(([\d,]+) nodes, ([\d,]+) relationships\)/,
    () => [graph.nodes.length, graph.edges.length]],
  ['Metamorphic variants and parity profiles', root, /([\d,]+) metamorphic variants and ([\d,]+) engine-parity profiles/,
    () => [variants.variants, parity.profiles]],
  ['Commission rerun, not the sealed intake', root, /\*\*(\d+)\/(\d+)\*\* on the 15 Dec 2026 rerun/, rerun],
  ['Draft structured intake', devpost, /risk level in (\d+)\/(\d+) examples/,
    () => [exampleCount('confirmed_match'), examples.cases.length]],
  ['Draft sealed intake', devpost, /(\d+)\/(\d+) levels in the sealed run/,
    () => [exampleCount('intake_match'), examples.cases.length]],
  ['Draft intake rerun', devpost, /and (\d+)\/(\d+) on the 15 December rerun/, rerun],
  ['Draft first question', devpost, /in (\d+)\/(\d+) cases in the sealed run/, () => [exampleCount('asked'), examples.cases.length]],
  ['WASM queries, not full classification parity', 'forge/docs/RUNS-ON-ATLASSIAN.md', /(\d+)\/(\d+) identical Cypher results/, () => {
    const { identical, total } = json('evaluations/parity_wasm.json');
    return [identical, total];
  }],
];

for (const [name, file, pattern, evidence] of CLAIMS) {
  test('docs claim: ' + name, () => {
    const match = pattern.exec(read(file));
    assert.ok(match, 'Missing claim in ' + file);
    assert.deepEqual(match.slice(1).map(number), evidence(), file);
  });
}

test('docs claim: the README and Devpost cite the same measured revision, not a current pass count', () => {
  const snapshot = read('evaluations/TEST_COUNT.md');
  const [, revision, total, failures, skips, py, app, live, ui, shared, expected] =
    /on main at `(\w+)` produced\s+`TOTAL: (\d+) passed, (\d+) failed, (\d+) skipped \(pytest (\d+), node (\d+), live (\d+), playwright (\d+)\)`\.\s+The total counts (\d+) shared role checks once and excludes (\d+) expected failures/.exec(snapshot);
  const pretty = (n) => Number(n).toLocaleString('en-US');
  assert.equal(Number(failures), 0);
  assert.equal(Number(total), Number(py) - Number(shared) + Number(app) + Number(live) + Number(ui));
  const summary = read(root).split('\n').find((line) => line.startsWith('| **Automated tests**'));
  for (const phrase of [pretty(total) + ' passing', revision, pretty(py) + ' Python passes',
    shared + ' overlapping role checks', (Number(app) + Number(live)) + ' Forge passes',
    app + ' app tests', live + ' against the local API', ui + ' Playwright passes',
    expected + ' expected failures', skips === '2' ? 'two skips' : skips + ' skips']) {
    assert.ok(summary.includes(phrase), phrase);
  }
  assert.ok(read(devpost).includes('at `' + revision + '` had ' + pretty(total) + ' passing tests'));
});

test('docs claim: each listed application date is backed by the named graph record', () => {
  const dates = [...read('forge/docs/DATES.md').matchAll(/^\| `(date_\w+)` \| (\d{4}-\d{2}-\d{2}) \|/gm)];
  const entries = new Map(graph.nodes.filter(({ id }) => id.startsWith('date_')).map((n) => [n.id, n.effective_date]));
  assert.equal(dates.length, entries.size);
  for (const [, id, date] of dates) {
    assert.equal(entries.get(id), date, id);
    entries.delete(id);
  }
  assert.equal(entries.size, 0);
  assert.ok(graph.nodes.every((node) => node.source && node.article), 'Source and article for each graph node');
});

test('docs claim: Rovo and MCP share all ten actions in the judged manifest', () => {
  const actions = manifest.modules.action.map((a) => a.key).sort();
  assert.equal(actions.length, 10);
  assert.deepEqual([...manifest.modules['rovo:agent'][0].actions].sort(), actions);
  assert.deepEqual([...manifest.modules['rovo:mcp'][0].tools].sort(), actions);
  assert.match(read(architecture), /Ten Forge actions shared/);
  assert.match(read(bonus), /ten Forge actions/);
  const mcp = read('forge/docs/MCP.md');
  assert.match(mcp, /ten actions as MCP tools/);
  assert.ok(mcp.includes('https://mcp.atlassian.com/forge/' + manifest.app.id.split('/').at(-1)));
  for (const table of [mcp.split('## Tools')[1].split('\n## ')[0], mcp.split('| Action | Use |')[1]]) {
    assert.deepEqual([...table.matchAll(/^\| `([a-z-]+)` \|/gm)].map((match) => match[1]).sort(), actions);
  }
});

test('docs claim: the Forge README counts and names the declared actions', () => {
  const actions = manifest.modules.action.map(({ key }) => key).sort();
  const readme = read(forge);
  const claims = [
    ['action module', /^\| `action` \(x(\d+)\) \|/m],
    ['MCP module', /^\| `rovo:mcp` \| `actpath-mcp` \| The same (\d+) declared actions as MCP tools;/m],
    ['Rovo prize', /^\| Best Rovo Agent \|[^\n]*? with (\d+) declared actions,/m],
    ['MCP prize', /^\| Best App with Atlassian MCP \|[^\n]*? with the same (\d+) declared tools;/m],
  ];
  for (const [label, pattern] of claims) {
    const [, count] = pattern.exec(readme) ?? [];
    assert.equal(Number(count), actions.length, 'Missing or incorrect ' + label + ' count in ' + forge);
  }
  const actionList = readme.split(/\r?\n\r?\n/).find((paragraph) => paragraph.startsWith('Actions: '));
  assert.ok(actionList, 'Missing action list in ' + forge);
  assert.deepEqual([...actionList.matchAll(/`([\w-]+)`/g)].map(([, key]) => key).sort(), actions);
});

test('docs claim: the judge walkthrough keeps the two what-if answers on their own steps', () => {
  const walkthrough = read(bonus).split('## Best Rovo Agent')[1]?.split('\n## ')[0];
  assert.ok(walkthrough, 'Missing Rovo judge walkthrough');
  const step = (n) => new RegExp('^' + n + '\\. (.+(?:\\r?\\n {3}[^\\r\\n]+)*)', 'm').exec(walkthrough)?.[1];
  const buy = step(5);
  const highRisk = step(6);
  assert.ok(buy && highRisk, 'Missing judge steps 5 or 6');
  assert.match(buy, /buy this AI instead of building it/i);
  assert.match(buy, /Expected: role deployer\s+and a\s+shorter list of duties/i);
  assert.match(highRisk, /what would take it out of high-risk/i);
  assert.match(highRisk, /Article 6\(3\) route is closed for this system because\s+ranking applicants is profiling/i);
  assert.doesNotMatch(highRisk, /\brole deployer\b/i);
});

test('docs claim: listing copy counts characters after joining wrapped lines', () => {
  const listing = read('forge/marketplace/LISTING.md');
  const length = (s) => [...s.trim().replace(/\s+/g, ' ')].length;
  const fields = [...listing.matchAll(/^## (?:Tagline|Summary) \(max (\d+) characters\)\s+(.+?)\s+\((\d+) characters\)/gm)];
  assert.equal(fields.length, 2);
  const [, name, named] = /App name \| (.*?) \((\d+) characters/.exec(listing);
  assert.equal(length(name), Number(named));
  for (const [, limit, text, count] of fields) {
    assert.equal(length(text), Number(count));
    assert.ok(Number(count) <= Number(limit));
  }
  const section = listing.split('## Highlights')[1].split('## Screenshot captions')[0];
  const highlights = [...section.matchAll(/^\d\. \*\*(.*?)\*\*\n([\s\S]+?)\n\n/gm)];
  const lengths = /Summary lengths: (\d+), (\d+) and (\d+)/.exec(listing).slice(1).map(Number);
  assert.deepEqual(highlights.map((m) => length(m[2])), lengths);
  assert.ok(highlights.every((m) => length(m[1]) <= 50 && length(m[2]) <= 220));
  const captions = [...listing.matchAll(/^\| [1-6] \| ([^|]+) \|/gm)];
  assert.equal(captions.length, 6);
  assert.ok(captions.every((m) => length(m[1]) <= 220));
});

test('docs claim: the example names, and every stated number of them, match the sample setup in order', () => {
  const sample = read('forge/src/sample.js').split('export const SAMPLE = {')[1].split('\n};')[0];
  // One entry per role. An entry with a `setting` is created only while that admin setting is on.
  const entries = sample.split(/\n(?= {2}\w+: \{\n)/).slice(1).map((entry) => ({
    name: /summary: '([^']+)'/.exec(entry)[1], optIn: /\n {4}setting: '\w+'/.test(entry),
  }));
  const rows = read('forge/docs/SAMPLE.md').split('\n').filter((s) => s.startsWith('| ')).slice(2)
    .map((row) => row.split('|')[1].trim());
  assert.deepEqual(rows, entries.map(({ name }) => name));
  const words = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const standard = words[entries.filter(({ optIn }) => !optIn).length];
  for (const [file, claim] of [
    ['forge/docs/SAMPLE.md', /creates (\w+) work items/],
    ['forge/e2e/FRESH-SITE.md', /(\w+) work items are created/],
    ['evaluations/CLAIMS.md', /register seeds (\w+) named items/],
  ]) assert.equal(claim.exec(read(file))?.[1].toLowerCase(), standard, file);
});

test('docs claim: draft penalty amounts and percentages are the cited article tiers, not predicted liabilities', () => {
  const draft = read(devpost);
  const claims = [...draft.matchAll(/Article 99\(([34])\) sets (?:a maximum of )?(€[\d,]+) or (\d+%)/g)];
  assert.equal(claims.length, 2);
  for (const [, paragraph, amount, percent] of claims) {
    const { article, text } = penaltyFor({ label: paragraph === '3' ? 'PROHIBITED' : 'HIGH-RISK' });
    assert.ok(article.startsWith('Article 99(' + paragraph + ')'));
    assert.ok(text.includes(amount) && text.includes(' ' + percent + ' '));
  }
  assert.ok(draft.includes('Article 99(6a)') && draft.includes('small mid-cap enterprises'));
});

test('docs claim: security limits and cache times match their owning components', () => {
  const security = read('forge/docs/SECURITY.md');
  const privacy = read('forge/docs/PRIVACY.md');
  const api = read('api/forge.py');
  const context = read('forge/src/twg/context.js');
  const client = read('forge/src/actpath.js');
  const max = (name) => Number(new RegExp('^    ' + name + ': .*max_length=([\\d_]+)', 'm').exec(api)[1].replaceAll('_', ''));
  const constant = (source, name) => Number(new RegExp('const ' + name + ' = (\\d+)').exec(source)[1]);
  const count = (source, pattern) => pattern.exec(source).slice(1).map(number);
  assert.deepEqual(count(security, /description at ([\d,]+) characters and title at (\d+)/), [max('description'), max('title')]);
  assert.deepEqual(count(security, /(\d+) Annex III points and (\d+) answers/), [max('annex_iii_points'), max('answers')]);
  assert.deepEqual(count(privacy, /capped at ([\d,]+) characters \(([\d,]+) characters in total/),
    [constant(context, 'MAX_CONTEXT_CHARS'), constant(context, 'ACTPATH_MAX_CHARS')]);
  assert.deepEqual(count(security, /context is capped at ([\d,]+) characters, (\d+) items per source and (\d+) seconds/),
    [constant(context, 'MAX_CONTEXT_CHARS'), constant(context, 'MAX_ITEMS_PER_SOURCE'), constant(context, 'QUERY_TIMEOUT_MS') / 1000]);
  assert.deepEqual(count(security, /time out after (\d+) s \(one retry of (\d+) s/),
    [constant(client, 'TIMEOUT_MS') / 1000, constant(client, 'RETRY_TIMEOUT_MS') / 1000]);
  const cacheMs = /const CACHE_TTL_MS = ([\d *]+);/.exec(client)[1].split('*').map(Number).reduce((a, b) => a * b);
  assert.deepEqual(count(privacy, /Used for (\d+) hours/), [cacheMs / 3_600_000]);
  assert.deepEqual(count(privacy, /Logical expiry after (\d+) minutes/),
    [constant(read('forge/src/twg/panel-context.js'), 'SNAPSHOT_TTL_MINUTES')]);
  assert.deepEqual(count(privacy, /At most (\d+) entries per item/), [constant(read('forge/src/decisions.js'), 'MAX_ENTRIES')]);
  assert.deepEqual(count(security, /CSV links expire after (\d+) minutes/),
    [constant(read('forge/src/evidence.js'), 'EXPORT_TTL_MINUTES')]);
});
