import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { jiraCoverage, uncheckedJiraJql } from '../src/jiraCoverage.js';
import { importBundled } from './support/bundle.js';

const reply = (data, status = 200) => ({ ok: status < 300, status, json: async () => data });
const item = (index, extra = {}) => ({ key: `AI-${index}`, fields: { summary: `Work item ${index}` }, ...extra });

test('JQL searches recent visible issues with multilingual words and excludes saved results and both internal labels', () => {
  const jql = uncheckedJiraJql();
  assert.match(jql, /^updated >= "-180d" AND aiActRisk IS EMPTY AND \(labels IS EMPTY OR labels NOT IN \("actpath-plan", "actpath-incident"\)\)/);
  for (const term of ['machine learning', 'maschinelles Lernen', 'apprentissage automatique', 'aprendizaje automático']) {
    assert.ok(jql.includes(`text ~ ${JSON.stringify('"' + term + '"')}`), term);
  }
  assert.match(jql, /ORDER BY updated DESC$/);
});

test('discovery returns at most 25 rows and an estimated count for the rest from the same JQL', async () => {
  const calls = [];
  const report = await jiraCoverage({ request: async (path, init) => {
    calls.push({ path: path.value, method: init.method, body: JSON.parse(init.body) });
    return calls.length === 1
      ? reply({ issues: Array.from({ length: 25 }, (_, index) => item(index + 1)), nextPageToken: 'next' })
      : reply({ count: 39 });
  } });
  assert.deepEqual(calls.map(({ path, method }) => [path, method]), [
    ['/rest/api/3/search/jql', 'POST'], ['/rest/api/3/search/approximate-count', 'POST'],
  ]);
  assert.equal(calls[0].body.maxResults, 25);
  assert.deepEqual(calls[0].body.properties, ['actpath-classification']);
  assert.equal(calls[1].body.jql, calls[0].body.jql);
  assert.equal(report.issues.length, 25);
  assert.equal(report.issues[0].url, '/browse/AI-1');
  assert.equal(report.hasMore, true);
  assert.equal(report.remainingEstimate, 14);
  assert.equal(new URL(report.searchUrl, 'https://example.test').searchParams.get('jql'), calls[0].body.jql);
});

test('an index lag cannot surface internal tickets or tickets that already carry a saved property', async () => {
  const report = await jiraCoverage({ request: async (path) => {
    assert.equal(path.value, '/rest/api/3/search/jql');
    return reply({ isLast: true, issues: [
      item(1),
      item(2, { properties: { 'actpath-classification': { riskLabel: 'HIGH-RISK' } } }),
      item(3, { fields: { labels: ['actpath-plan'] } }),
      item(4, { fields: { labels: ['actpath-incident'] } }),
    ] });
  } });
  assert.deepEqual(report.issues.map(({ key }) => key), ['AI-1']);
  assert.equal(report.hasMore, false);
  assert.equal(report.remainingEstimate, null);
});

test('slow search is stopped before Forge times out, and a slow count keeps the successful page', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const slow = () => new Promise(() => {});
  let searchSignal;
  const first = jiraCoverage({ request: (path, init) => {
    assert.equal(path.value, '/rest/api/3/search/jql');
    searchSignal = init.signal;
    return slow();
  } });
  const rejected = assert.rejects(first, /Jira keyword search timed out/);
  t.mock.timers.tick(10000);
  await rejected;
  assert.equal(searchSignal.aborted, true);

  let countSignal;
  const second = jiraCoverage({ request: (path, init) => {
    if (path.value === '/rest/api/3/search/jql') return reply({ issues: [item(10)], isLast: false });
    countSignal = init.signal;
    return slow();
  } });
  await new Promise(setImmediate);
  assert.ok(countSignal);
  t.mock.timers.tick(10000);
  const report = await second;
  assert.equal(countSignal.aborted, true);
  assert.deepEqual(report.issues.map(({ key }) => key), ['AI-10']);
  assert.equal(report.hasMore, true);
  assert.equal(report.remainingEstimate, null);
});

test('the Jira register lets a user request keyword discovery and open the candidate issue', async () => {
  const { RegisterView } = await importBundled('src/frontend/register.jsx');
  let view;
  const calls = [];
  globalThis.__invoke = async (key) => {
    calls.push(key);
    if (key === 'sampleProjects') return { ok: true, projects: [{ key: 'AI', name: 'AI systems' }], samples: null };
    return {
      ok: true, issues: [{ key: 'AI-12', summary: 'News recommendation', url: '/browse/AI-12' }],
      hasMore: true, remainingEstimate: null, terms: ['AI', 'recommendation'], searchUrl: '/issues/?jql=some-query',
    };
  };
  try {
    await act(async () => {
      view = TestRenderer.create(React.createElement(RegisterView, {
        risk: null, loading: false, data: { ok: true, home: 'jira', jira: { ok: true, issues: [] } },
      }));
    });
    const find = view.root.findAllByType('Button').find(({ children }) => children.includes('Find unchecked work items'));
    assert.ok(find);
    // The start block asks for the projects by itself; the keyword search waits for the click.
    assert.deepEqual(calls, ['sampleProjects'], 'register load alone does not search for candidates');
    await act(async () => find.props.onClick());
    assert.deepEqual(calls, ['sampleProjects', 'jiraCoverage']);
    const links = view.root.findAllByType('Link');
    assert.ok(links.some(({ props, children }) => props.href === '/browse/AI-12' && children.includes('Check now for AI-12')));
    assert.ok(links.some(({ props, children }) => props.href === '/issues/?jql=some-query' && children.includes('See more matches in Jira')));
    assert.match(JSON.stringify(view.toJSON()), /keyword matches.*EU AI Act check for a verdict/);
  } finally {
    delete globalThis.__invoke;
  }
});
