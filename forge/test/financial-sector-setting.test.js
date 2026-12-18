// T75: the financial-sector notes are an admin opt-in. Off by default, so no request or cache key changes.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const bodies = [];
mock.module('@forge/api', {
  defaultExport: {},
  namedExports: {
    route: (s) => s.join(''),
    fetch: async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return { ok: true, status: 200, text: async () => JSON.stringify({ status: 'classified', verdict: { label: 'MINIMAL' } }) };
    },
  },
});

const { classify, classifyCacheKey, setClassifyCache, setFinancialSectorSetting } = await import('../src/actpath.js');
const { normaliseSettings, DEFAULT_SETTINGS } = await import('../src/review.js');
setClassifyCache(null);
const request = { description: 'Our bank builds an AI credit-scoring model.', answers: {} };

test('with the setting off (default) the request is sent unchanged', async () => {
  bodies.length = 0;
  setFinancialSectorSetting(async () => false);
  await classify(request);
  assert.deepEqual(bodies, [request]);
  assert.equal('financialSectorEnabled' in DEFAULT_SETTINGS, false);
  assert.equal(normaliseSettings({}).financialSectorEnabled, undefined);
  assert.equal(normaliseSettings({ financialSectorEnabled: 'yes' }).financialSectorEnabled, undefined, 'only a real true turns it on');
});

test('with the setting on the backend is asked to apply the financial-sector rules', async () => {
  bodies.length = 0;
  setFinancialSectorSetting(async () => true);
  await classify(request);
  assert.deepEqual(bodies, [{ ...request, financial_sector_rules: true }]);
  assert.equal(normaliseSettings({ financialSectorEnabled: true }).financialSectorEnabled, true);
  assert.notEqual(classifyCacheKey(request), classifyCacheKey({ ...request, financial_sector_rules: true }),
    'an opted-in result never reuses a cached result made without the rules');
});

test('a caller that sets the flag itself wins', async () => {
  bodies.length = 0;
  setFinancialSectorSetting(async () => true);
  await classify({ ...request, financial_sector_rules: false });
  assert.equal(bodies[0].financial_sector_rules, false);
});
