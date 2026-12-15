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

test('the legacy list call keeps its original filters and output', async () => {
  const listing = { total: 0, counts: {}, issues: [] };
  const result = await listPortfolio({ projectKey: 'AI', riskLabel: 'HIGH-RISK' }, (...args) => {
    assert.deepEqual(args, [{ projectKey: 'AI', riskLabel: 'HIGH-RISK' }]);
    return listing;
  });
  assert.equal(result, listing);
});
