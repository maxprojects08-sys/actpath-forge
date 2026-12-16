import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

let calls = [];
let remoteCalls = 0;
let error;
mock.module('@forge/api', { namedExports: { fetch: async () => {
  remoteCalls++;
  assert.fail('Local engine must never fetch the remote API');
} } });
mock.module('@forge/kvs', { namedExports: { kvs: { get: async () => undefined, set: async () => {} } } });
mock.module('../src/engine/mode.js', { namedExports: { ENGINE_MODE: 'local' } });
mock.module('../src/engine/local.js', { namedExports: { localCall: async (path, options) => {
  calls.push({ path, ...options });
  if (error) throw error;
  return path === '/api/health' ? { status: 'ok' } : { status: 'needs_input', question: { id: 'role' } };
} } });

const { classify, warmUp, ActPathError } = await import('../src/actpath.js');

test('local mode sends health and classify requests only to the local engine', async () => {
  const request = { description: 'We rank job applicants.', role: 'provider' };
  assert.equal(await warmUp(), true);
  assert.deepEqual(await classify(request, { fresh: true }), { status: 'needs_input', question: { id: 'role' } });
  assert.deepEqual(calls, [
    { path: '/api/health', method: 'GET', body: undefined },
    { path: '/api/forge/classify', method: 'POST', body: request },
  ]);
  assert.equal(remoteCalls, 0);
});

test('local errors preserve HTTP-style codes and never recommend egress', async () => {
  const request = { description: 'We rank job applicants.' };
  for (const [status, code, count] of [[404, 'api_not_found', 1], [403, 'api_auth', 1], [429, 'api_server', 1], [422, 'api_rejected', 1], [503, 'api_server', 2], [undefined, 'api_server', 2]]) {
    calls = [];
    // Unknown internal failure messages must not be shown to the user.
    error = Object.assign(new Error(status ? 'Invalid local request' : 'Internal failure at actpath-forge-api.vercel.app'), { status });
    await assert.rejects(classify(request, { fresh: true }), (err) => {
      assert.ok(err instanceof ActPathError);
      assert.equal(err.status, status ?? 503);
      assert.equal(err.code, code);
      assert.doesNotMatch(err.message, /vercel\.app|usual address|redeploying/);
      if (status === 422) assert.equal(err.message, 'Invalid local request');
      return true;
    });
    assert.equal(calls.length, count);
  }
  assert.equal(await warmUp(), false);
  assert.equal(remoteCalls, 0);
});
