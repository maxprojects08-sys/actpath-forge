import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMcpClient, findTool, mcpUrl, parseMessages, toolData, discoverAuth } from '../../src/rovo/mcpClient.js';

const UUID = '3f2a9c1e-1b2c-4d5e-8f90-1234567890ab';

test('mcpUrl takes the UUID from the app ARI', () => {
  assert.equal(mcpUrl(`ari:cloud:ecosystem::app/${UUID}`), `https://mcp.atlassian.com/forge/${UUID}`);
  assert.equal(mcpUrl(UUID), `https://mcp.atlassian.com/forge/${UUID}`);
  assert.throws(() => mcpUrl('ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000'), /forge register/);
  assert.throws(() => mcpUrl('nope'), /not a Forge app id/);
});

test('parseMessages reads JSON and server-sent events', () => {
  assert.deepEqual(parseMessages('application/json', '{"id":1}'), [{ id: 1 }]);
  assert.deepEqual(parseMessages('text/event-stream', 'event: message\ndata: {"id":1}\n\ndata: {"id":2}\n\n'), [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(parseMessages('application/json', ''), []);
});

test('toolData prefers structured content and parses JSON text', () => {
  assert.deepEqual(toolData({ structuredContent: { a: 1 }, content: [] }), { a: 1 });
  assert.deepEqual(toolData({ content: [{ type: 'text', text: '{"status":"classified"}' }] }), { status: 'classified' });
  assert.equal(toolData({ content: [{ type: 'text', text: 'plain' }] }), 'plain');
  assert.equal(toolData({ content: [] }), null);
});

test('findTool matches exact or decorated names', () => {
  const tools = [{ name: 'actpath_classify-ai-system' }, { name: 'compare-what-if' }];
  assert.equal(findTool(tools, 'compare-what-if').name, 'compare-what-if');
  assert.equal(findTool(tools, 'classify-ai-system').name, 'actpath_classify-ai-system');
  assert.equal(findTool(tools, 'missing'), undefined);
});

function fakeServer(handler) {
  const seen = [];
  const fetchImpl = async (url, init) => {
    const message = JSON.parse(init.body);
    seen.push({ url, headers: init.headers, message });
    const { status = 200, body = '', type = 'application/json', session } = handler(message) ?? { status: 202 };
    const headers = new Map([['content-type', type]]);
    if (session) headers.set('mcp-session-id', session);
    return { ok: status < 300, status, headers: { get: (k) => headers.get(k.toLowerCase()) ?? null }, text: async () => body };
  };
  return { fetchImpl, seen };
}

test('client initializes, keeps the session, pages tools and calls one', async () => {
  const { fetchImpl, seen } = fakeServer((m) => {
    if (m.method === 'initialize') return { body: JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'forge' } } }), session: 's-1' };
    if (m.method === 'notifications/initialized') return { status: 202 };
    if (m.method === 'tools/list' && !m.params.cursor) return { body: JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'a' }], nextCursor: 'c2' } }) };
    if (m.method === 'tools/list') return { type: 'text/event-stream', body: `data: ${JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'b' }] } })}\n\n` };
    if (m.method === 'tools/call') return { body: JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: '{"status":"compared"}' }] } }) };
    return null;
  });
  const client = createMcpClient({ url: 'https://mcp.test/forge/x', token: 'secret-token', fetchImpl });
  const info = await client.initialize();
  assert.equal(info.serverInfo.name, 'forge');
  assert.equal(client.sessionId, 's-1');
  assert.deepEqual((await client.listTools()).map((t) => t.name), ['a', 'b']);
  const out = await client.callTool('b', { change: '{}' });
  assert.deepEqual(out.data, { status: 'compared' });
  assert.equal(seen[0].headers.Authorization, 'Bearer secret-token');
  assert.equal(seen[0].headers['Mcp-Session-Id'], undefined);
  assert.equal(seen.at(-1).headers['Mcp-Session-Id'], 's-1');
  assert.deepEqual(seen.at(-1).message.params, { name: 'b', arguments: { change: '{}' } });
});

test('client explains auth failures without echoing the token', async () => {
  const { fetchImpl } = fakeServer(() => ({ status: 401, body: 'unauthorized' }));
  const client = createMcpClient({ url: 'https://mcp.test', token: 'secret-token', fetchImpl });
  await assert.rejects(client.initialize(), (error) => error.status === 401 && !error.message.includes('secret-token'));
  const forbidden = createMcpClient({ url: 'https://mcp.test', token: 't', fetchImpl: fakeServer(() => ({ status: 403 })).fetchImpl });
  await assert.rejects(forbidden.initialize(), /Connected apps/);
});

test('client surfaces JSON-RPC errors', async () => {
  const { fetchImpl } = fakeServer((m) => ({ body: JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'Unknown tool' } }) }));
  const client = createMcpClient({ url: 'https://mcp.test', token: 't', fetchImpl });
  await assert.rejects(client.callTool('x', {}), /Unknown tool/);
});

test('discoverAuth follows the 401 challenge to the OAuth metadata without sending a token', async () => {
  const url = 'https://mcp.atlassian.com/forge/11111111-2222-4333-8444-555555555555';
  const meta = 'https://mcp.atlassian.com/.well-known/oauth-protected-resource/forge/11111111-2222-4333-8444-555555555555';
  const seen = [];
  const json = (body) => ({ ok: true, status: 200, json: async () => body, headers: { get: () => null } });
  const fake = async (target, init = {}) => {
    seen.push({ target, auth: init.headers?.Authorization });
    if (target === url) return { ok: false, status: 401, headers: { get: (h) => (h === 'www-authenticate' ? `Bearer resource_metadata="${meta}"` : null) } };
    if (target === meta) return json({ resource: url, authorization_servers: ['https://auth.atlassian.com/x'], scopes_supported: ['read:jira-work'] });
    if (target === 'https://mcp.atlassian.com/.well-known/oauth-authorization-server') return json({ registration_endpoint: 'https://mcp.atlassian.com/v1/register', code_challenge_methods_supported: ['S256'] });
    return { ok: false, status: 404, headers: { get: () => null } };
  };
  const report = await discoverAuth(url, fake);
  assert.equal(report.ok, true, JSON.stringify(report.steps));
  assert.equal(report.steps.length, 4);
  assert.deepEqual(report.scopes, ['read:jira-work']);
  assert.ok(seen.every((c) => c.auth === undefined));

  const open = await discoverAuth(url, async () => ({ ok: true, status: 200, headers: { get: () => null } }));
  assert.equal(open.ok, false);
  assert.equal(open.steps.length, 1);
});
