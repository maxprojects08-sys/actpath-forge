import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listPortfolio } from '../../src/rovo/portfolio.js';

test('invalid dates and review flags are refused before Jira is queried', async () => {
  const unexpected = () => assert.fail('Search should not run for invalid filters');
  await assert.rejects(listPortfolio({ dueBefore: '2027-02-29' }, unexpected), /dueBefore must be a calendar date/);
  await assert.rejects(listPortfolio({ changesOn: '02/12/2027' }, unexpected), /changesOn must be a calendar date/);
  await assert.rejects(listPortfolio({ unreviewedOnly: 'maybe' }, unexpected), /unreviewedOnly must be true or false/);
});

test('portfolio filters across Jira pages and caps the response at 50 matching systems', async () => {
  const calls = [];
  const search = async (filters, { portfolio, nextPageToken }) => {
    assert.equal(portfolio, true);
    assert.deepEqual(filters, { projectKey: undefined, riskLabel: 'HIGH-RISK' });
    calls.push(nextPageToken);
    const date = nextPageToken ? '2027-12-02' : '2026-08-02';
    const issues = Array.from({ length: nextPageToken ? 51 : 50 }, (_, index) => ({
      key: (nextPageToken ? 'BANK-' : 'HELP-') + index, riskLabel: 'HIGH-RISK', dutyDates: [{ date, count: 1 }],
    }));
    return { issues, nextPageToken: nextPageToken ? null : 'next' };
  };
  const result = await listPortfolio({ changesOn: '2027-12-02', riskLevel: 'HIGH-RISK' }, search);
  assert.deepEqual(calls, [undefined, 'next']);
  assert.equal(result.issues.length, 50);
  assert.ok(result.issues.every(({ key }) => key.startsWith('BANK-')));
  assert.equal(result.truncated, true);
});

test('the plain list leaves out internal data and says when Jira has more than the first page', async () => {
  const issue = { key: 'AI-1', id: '10001', summary: 'CV ranker', status: 'To Do', riskLabel: 'HIGH-RISK', plainLabel: 'High-risk AI system', role: 'provider', annexIiiPoints: '4(a)',
    nextDeadline: '2027-12-02', dutyDates: [{ date: '2027-12-02', count: 19 }], classifiedOn: '2026-12-14', evaluatedAsOf: '2026-12-14', stale: false, recheck: null, articles: ['Article 9'],
    dutyCount: 20, textHash: 'deadbeef', reviewState: 'unreviewed', review: { state: 'reviewed' }, graphVersion: 'v', datedDuties: [], dateDetailsComplete: true };
  const search = (nextPageToken) => async (filters) => {
    assert.deepEqual(filters, { projectKey: 'AI', riskLabel: 'HIGH-RISK' });
    return { jql: 'aiActRisk = "HIGH-RISK"', total: 1, counts: { 'HIGH-RISK': 1 }, issues: [issue], nextPageToken };
  };
  const result = await listPortfolio({ projectKey: 'AI', riskLabel: 'HIGH-RISK' }, search('next'));
  assert.equal(result.status, 'listed');
  assert.equal(result.truncated, true);
  assert.match(result.disclaimer, /not legal advice/);
  assert.deepEqual(result.issues[0], { key: 'AI-1', summary: 'CV ranker', status: 'To Do', riskLabel: 'HIGH-RISK', plainLabel: 'High-risk AI system', role: 'provider', annexIiiPoints: '4(a)',
    nextDeadline: '2027-12-02', dutyCount: 20, articles: ['Article 9'], classifiedOn: '2026-12-14', stale: false, reviewState: 'reviewed' });
  assert.equal((await listPortfolio({ projectKey: 'AI', riskLabel: 'HIGH-RISK' }, search(null))).truncated, false);
});
