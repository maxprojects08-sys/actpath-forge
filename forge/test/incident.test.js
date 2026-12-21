import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  INCIDENT_TYPES, INCIDENT_LABEL, PRACTICE_LABEL, dayNumber, daysFromQuote, dueDate,
  incidentEligibility, dutyApplication, countdown,
} from '../src/legal/incident-clock.js';
import { INCIDENT_QUOTES } from '../src/legal/article-73.js';

const route = (strings, ...values) => strings.reduce((a, s, i) => a + s + (i < values.length ? values[i] : ''), '');
let jiraRequest;
mock.module('@forge/api', { defaultExport: { asUser: () => ({ requestJira: (...args) => jiraRequest(...args) }) }, namedExports: { route, fetch: async () => { throw new Error('No external API calls allowed'); } } });
mock.module('@forge/kvs', { namedExports: { kvs: {} } });
const { createIncident, listIncidents, incidentDescription } = await import('../src/incident.js');
const { refuseIncidentItem } = await import('../src/incident-guard.js');
const { readIssue } = await import('../src/jira.js');

const provider = { riskLabel: 'HIGH-RISK', role: 'provider', datedDuties: [{ id: 'provider_serious_incidents', article: 'Article 73', date: '2027-12-02' }] };
const issue = { key: 'PLAT-33510', projectKey: 'PLAT', summary: 'Hiring assistant', labels: [] };
const payload = { awarenessDate: '2026-12-28', type: 'standard', requestId: '833f1e15-88b6-4049-8aa1-052146be3810' };

test('all generated legal quotes and sources exactly match the graph; limits come from matching phrases', () => {
  const { nodes } = JSON.parse(readFileSync(new URL('../../data/ai_act.json', import.meta.url), 'utf8'));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const [label, quote] of Object.entries(INCIDENT_QUOTES)) {
    const node = byId.get(label === '26(5)' ? 'text_art_26_par_5' : `text_art_73_par_${label}`);
    assert.equal(quote.text, node.verbatim_text);
    assert.equal(quote.url, node.source_url);
  }
  assert.match(byId.get('text_art_73_par_2').verbatim_text, /not later than 15 days/);
  assert.match(byId.get('text_art_73_par_3').verbatim_text, /not later than two days/);
  assert.match(byId.get('text_art_73_par_4').verbatim_text, /not later than 10 days/);
  assert.deepEqual(INCIDENT_TYPES.map((t) => t.days), [15, 2, 10]);
  for (const t of INCIDENT_TYPES) assert.equal(t.days, daysFromQuote(byId.get(`text_art_73_par_${t.paragraph}`).verbatim_text));
  assert.match(INCIDENT_QUOTES['26(5)'].text, /immediately inform first the provider/);
});

test('eligibility is the saved high-risk provider (including dual role), not an unsaved verdict', () => {
  assert.equal(incidentEligibility(null), 'none');
  assert.equal(incidentEligibility(provider), 'provider');
  assert.equal(incidentEligibility({ ...provider, role: ['deployer', 'provider'] }), 'provider');
  assert.equal(incidentEligibility({ ...provider, role: 'deployer' }), 'deployer');
  for (const riskLabel of ['MINIMAL', 'PROHIBITED', 'TRANSPARENCY']) assert.equal(incidentEligibility({ ...provider, riskLabel }), 'none');
  assert.equal(incidentEligibility({ ...provider, role: 'non-provider' }), 'none');
  assert.equal(dutyApplication(provider), '2027-12-02');
  assert.equal(dutyApplication({ ...provider, datedDuties: [{ article: 'Article 73', date: '2027-12-02', id: 'unrelated' }] }), null);
  assert.equal(dutyApplication({ ...provider, datedDuties: [], dutyDates: [{ date: '2027-12-02' }] }), null);
});

test('date-only calculation spans month/year, leap day and rejects nonexistent or invalid dates', () => {
  assert.equal(dueDate('2026-12-28', 'standard'), '2027-01-12');
  assert.equal(dueDate('2028-02-28', 'widespread'), '2028-03-01');
  assert.equal(dueDate('2027-01-28', 'death'), '2027-02-07');
  assert.equal(dueDate('2026-02-29', 'standard'), null);
  assert.equal(dueDate('2026-12-31', 'unknown'), null);
  assert.equal(dayNumber('2026-12-32'), null);
  assert.deepEqual(countdown({ dueDate: '2027-01-12' }, '2027-01-03'), { text: 'Due in 9 days', urgent: false });
  assert.deepEqual(countdown({ dueDate: '2027-01-12' }, '2027-01-11'), { text: 'Due in 1 day', urgent: true });
  assert.deepEqual(countdown({ dueDate: '2027-01-12' }, '2027-01-12'), { text: 'Due today', urgent: true });
  assert.deepEqual(countdown({ dueDate: '2027-01-12' }, '2027-01-13'), { text: 'Overdue', urgent: true });
  assert.deepEqual(countdown({ done: true, dueDate: '2027-01-12' }, '2027-01-13'), { text: 'Reported', urgent: false });
});

function fake({ linkFails = false, security = null } = {}) {
  const calls = [];
  let report;
  let fail = linkFails;
  const kv = new Map();
  const response = (status, body) => ({ status, ok: status < 400, text: async () => body ? JSON.stringify(body) : '' });
  const request = async (path, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path, method: init.method ?? 'GET', body });
    if (path === '/rest/api/3/issue/PLAT-33510?fields=security') return response(200, { fields: { security } });
    if (path === '/rest/api/3/search/jql') return response(200, { issues: report ? [report] : [], isLast: true });
    if (path === '/rest/api/3/issue/createmeta/PLAT/issuetypes') return response(200, { issueTypes: [{ id: '1', name: 'Story', hierarchyLevel: 0 }, { id: '2', name: 'Task', hierarchyLevel: 0 }, { id: '3', name: 'Sub-task', subtask: true }] });
    if (path === '/rest/api/3/issue' && init.method === 'POST') {
      report = { key: 'PLAT-33550', fields: { ...body.fields, status: { statusCategory: { key: 'new' } } } };
      return response(201, { key: report.key });
    }
    if (path === '/rest/api/3/issue/PLAT-33550?fields=labels,duedate,status') return response(200, report);
    if (path === '/rest/api/3/issueLink') {
      if (fail) { fail = false; return response(503); }
      return response(201);
    }
    throw new Error(`Unexpected ${path}`);
  };
  const store = {
    get: async (key) => kv.get(key),
    set: async (key, value, options) => {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && kv.has(key)) throw Error('already exists');
      kv.set(key, value);
    },
    delete: async (key) => kv.delete(key),
  };
  return { calls, request, store, accountId: 'fixture-user', now: () => '2026-12-31' };
}

test('creates a linked standard Jira task with exact legal text, due date, label and practice marker; same request links idempotently', async () => {
  const f = fake();
  const first = await createIncident(issue, provider, payload, f);
  assert.deepEqual(first, { key: 'PLAT-33550', dueDate: '2027-01-12', done: false, practice: true });
  const create = f.calls.find((c) => c.path === '/rest/api/3/issue');
  assert.equal(create.body.fields.summary, 'Serious incident report: Hiring assistant');
  assert.equal(create.body.fields.issuetype.id, '2');
  assert.equal(create.body.fields.project.key, 'PLAT');
  assert.equal(create.body.fields.duedate, '2027-01-12');
  assert.ok(create.body.fields.labels.includes(INCIDENT_LABEL));
  assert.ok(create.body.fields.labels.includes(PRACTICE_LABEL));
  const paragraphs = create.body.fields.description.content.flatMap((p) => p.content.map((t) => t.text));
  assert.ok(paragraphs.includes(INCIDENT_QUOTES['1'].text));
  assert.ok(paragraphs.includes(INCIDENT_QUOTES['2'].text));
  assert.ok(paragraphs.includes('Practice run, the duty applies from 2027-12-02.'));
  assert.ok(paragraphs.includes('Legal information, not legal advice.'));
  const link = f.calls.find((c) => c.path === '/rest/api/3/issueLink');
  assert.deepEqual(link.body, { type: { name: 'Relates' }, inwardIssue: { key: issue.key }, outwardIssue: { key: first.key } });
  assert.deepEqual(await createIncident(issue, provider, payload, f), first);
  assert.equal(f.calls.filter((c) => c.path === '/rest/api/3/issue').length, 1);
  assert.equal(f.calls.filter((c) => c.path === '/rest/api/3/issueLink').length, 2);
  assert.deepEqual(await listIncidents(issue, f.request), [first]);
});

test('finds the reports on a site whose link names are translated or renamed', async () => {
  const f = fake();
  const first = await createIncident(issue, provider, payload, f);
  // Jira answers 200 with an empty list for a link name it does not know, so the clock would say "no report".
  const request = async (path, init = {}) => {
    const jql = init.body ? JSON.parse(init.body).jql : '';
    if (path === '/rest/api/3/search/jql' && /linkedIssues\("[^"]+",/.test(jql)) return { status: 200, ok: true, text: async () => '{"issues":[],"isLast":true}' };
    return f.request(path, init);
  };
  assert.deepEqual(await listIncidents(issue, request), [first]);
});

test('links the report with the symmetric link type of the site when there is no "Relates"', async () => {
  const f = fake();
  const linked = [];
  const request = async (path, init = {}) => {
    const answer = (status, body) => ({ status, ok: status < 400, text: async () => body ? JSON.stringify(body) : '' });
    if (path === '/rest/api/3/issueLinkType') return answer(200, { issueLinkTypes: [{ id: '1', name: 'Blockiert', inward: 'wird blockiert von', outward: 'blockiert' }, { id: '2', name: 'Bezug', inward: 'bezieht sich auf', outward: 'bezieht sich auf' }] });
    if (path === '/rest/api/3/issueLink') {
      const { type } = JSON.parse(init.body);
      if (type.name) return answer(404, { errorMessages: ["No issue link type with name 'Relates' found."] });
      linked.push(type);
      return answer(201);
    }
    return f.request(path, init);
  };
  assert.equal((await createIncident(issue, provider, payload, { ...f, request })).key, 'PLAT-33550');
  assert.deepEqual(linked, [{ id: '2' }]);
});

test('link failure allows retrying the same form without recreating the report', async () => {
  const f = fake({ linkFails: true });
  await assert.rejects(createIncident(issue, provider, payload, f), /PLAT-33550 was created but could not be linked/);
  assert.equal((await createIncident(issue, provider, payload, f)).key, 'PLAT-33550');
  assert.equal(f.calls.filter((c) => c.path === '/rest/api/3/issue').length, 1);
  await assert.rejects(createIncident(issue, provider, { ...payload, type: 'death' }, f), /already used/);
});

test('refuses deployers, missing dated duty, invalid/future awareness and restricted work items before creating', async () => {
  const f = fake({ security: { id: 'hidden' } });
  await assert.rejects(createIncident(issue, { ...provider, role: 'deployer' }, payload, f), /Only a saved high-risk provider/);
  await assert.rejects(createIncident(issue, { ...provider, datedDuties: [] }, payload, f), /no dated Article 73 duty/);
  await assert.rejects(createIncident(issue, provider, { ...payload, awarenessDate: '2027-01-01' }, f), /valid incident type and awareness date/);
  await assert.rejects(createIncident(issue, provider, payload, f), /restricted visibility/);
  assert.equal(f.calls.filter((c) => c.method === 'POST').length, 0);
});

test('all incident types quote their own paragraph, and an in-force report is not labelled a drill', async () => {
  for (const type of INCIDENT_TYPES) {
    const adf = incidentDescription({ issue, awareness: '2027-12-02', type, due: dueDate('2027-12-02', type.id), appliesFrom: '2027-12-02', practice: false });
    const text = adf.content.flatMap((p) => p.content.map((t) => t.text));
    assert.ok(text.includes(type.text));
    assert.ok(text.includes(INCIDENT_QUOTES['1'].text));
    assert.ok(text.some((t) => /outer legal maximum, not a waiting period/.test(t)));
  }
  const f = { ...fake(), now: () => '2028-01-01' };
  const report = await createIncident(issue, provider, { ...payload, awarenessDate: '2027-12-31', type: 'death' }, f);
  assert.equal(report.practice, false);
  assert.equal(report.dueDate, '2028-01-10');
});

test('the issue read seam rejects incident labels before any classifier request', async () => {
  const report = { ...issue, labels: [INCIDENT_LABEL] };
  assert.throws(() => refuseIncidentItem(report), { code: 'incident_item' });
  assert.doesNotThrow(() => refuseIncidentItem(issue));
  jiraRequest = async () => ({ status: 200, ok: true, json: async () => ({ id: '33', fields: { labels: [INCIDENT_LABEL], summary: 'Serious incident report' } }) });
  await assert.rejects(readIssue('PLAT-33550'), { code: 'incident_item' });
});
