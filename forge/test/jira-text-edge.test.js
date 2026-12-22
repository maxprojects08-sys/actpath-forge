// Exercise the real Jira reader, panel resolver and rendered panel. The mocked classifier
// asks a question: these are text-transport tests, not predictions of a legal verdict.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { route } from './support/forge-api-mock.js';

const summary = 'AI field notebook';
const context = {
  extension: { issue: { key: 'LAB-56' } }, siteUrl: 'https://example.atlassian.net',
  cloudId: '4bf4408b-199d-40c1-bc28-185457440845',
};
const { question } = JSON.parse(readFileSync(new URL('./fixtures/needs-input-role.json', import.meta.url)));
let issue;
let linkedEpic = null;

mock.module('@forge/api', {
  defaultExport: {
    asUser: () => ({
      requestJira: async (path) => {
        issue.reads.push(path);
        if (linkedEpic && path.includes(linkedEpic.key)) return Response.json(linkedEpic);
        if (linkedEpic && path.includes('/search/jql')) return Response.json({ issues: [] });
        const fields = path.endsWith('?fields=security') ? { security: null } : issue.fields;
        return Response.json({ id: '1056', key: 'LAB-56', fields });
      },
      requestTeamworkGraph: async () => {
        issue.graphReads++;
        return Response.json({ data: {} });
      },
    }),
  },
  namedExports: {
    route,
    fetch: async (url, init) => {
      assert.equal(new URL(url).pathname, '/api/forge/classify');
      issue.requests.push(JSON.parse(init.body));
      return Response.json({ status: 'needs_input', question });
    },
  },
});
mock.module('@forge/kvs', { namedExports: { kvs: { get: async () => undefined, set: async () => {} } } });
mock.module('@forge/resolver', { defaultExport: class {
  definitions = {};
  define(name, fn) { this.definitions[name] = fn; }
  getDefinitions() { return this.definitions; }
} });
const { resolver } = await import('../src/index.js');
const { IssuePanel } = await importBundled('src/frontend/issue-panel.jsx');

function visibleText(node) {
  if (typeof node === 'string') return node;
  return (node?.children ?? []).map(visibleText).join(' ');
}

async function openPanel(fields) {
  issue = { fields: { summary, ...fields }, requests: [], reads: [], graphReads: 0 };
  globalThis.__invoke = async (name, payload) => {
    if (name !== 'classifyIssue') return { ok: true, dismissed: true };
    issue.reply = await resolver.classifyIssue({ context, payload });
    return issue.reply;
  };
  let panel;
  try {
    await act(async () => { panel = TestRenderer.create(React.createElement(IssuePanel)); });
    return { ...issue, rendered: visibleText(panel.toJSON()) };
  } finally {
    await act(async () => panel?.unmount());
    delete globalThis.__invoke;
  }
}

const doc = (...content) => ({ type: 'doc', version: 1, content });
const text = (value) => ({ type: 'text', text: value });
const paragraph = (...content) => ({ type: 'paragraph', content });

async function checked(description) {
  const { reply, rendered, requests } = await openPanel({ description });
  assert.equal(reply.ok, true, reply.error);
  assert.deepEqual(requests, [{ ...reply.request, all_duties: true }], 'the panel receives exactly the text submitted, and asks for every duty');
  assert.ok(rendered.includes(question.question), 'the user can answer the classifier question');
  return { sent: requests[0].description, rendered };
}

for (const [label, fields] of [
  ['missing description', {}],
  ['blank ADF description', { description: doc(paragraph(text('  \t '))) }],
  ['comment-only description', { description: null, comment: { comments: [
    { body: doc(paragraph(text('Private orchid inventory automation'))) },
  ] } }],
]) {
  test(`Jira: ${label} prompts for a description without sending a summary or reading comments`, async () => {
    const { reply, requests, reads, graphReads, rendered } = await openPanel({ summary: 'Field notebook', ...fields });
    assert.equal(reply.code, 'empty_input');
    assert.deepEqual(requests, []);
    assert.equal(graphReads, 0);
    assert.equal(reads.length, 1);
    assert.doesNotMatch(reads[0], /comment/);
    assert.match(rendered, /This work item has nothing to check yet/);
    assert.match(rendered, /Describe the AI system/);
    assert.doesNotMatch(rendered, /Private orchid inventory/);
  });
}

test('Jira: a title that names an AI use is checked without a description, and the panel says so', async () => {
  const { reply, requests, rendered } = await openPanel({ summary: 'AI that ranks job applicants', description: null });
  assert.equal(reply.ok, true, reply.error);
  assert.deepEqual(requests, [{ description: 'AI that ranks job applicants', all_duties: true }]);
  assert.deepEqual(reply.notices, ['title_only']);
  assert.match(rendered, /Only the title was read/);
  assert.ok(rendered.includes(question.question));
  // The epic above it was read as well, and the notice says so.
  linkedEpic = { key: 'LAB-1', fields: { summary: 'Hiring assistant', description: doc(paragraph(text('We rank job applicants for our HR team.'))) } };
  const linked = await openPanel({ summary: 'AI scoring service', description: null, parent: { key: 'LAB-1' } });
  linkedEpic = null;
  assert.match(linked.requests[0].description, /We rank job applicants for our HR team/);
  assert.deepEqual(linked.reply.notices, ['title_and_linked']);
  assert.match(linked.rendered, /Only the title and linked work were read/);
  // With a description there is nothing to say about the title.
  assert.doesNotMatch((await openPanel({ description: doc(paragraph(text('It ranks applicants.'))) })).rendered, /Only the title was read/);
});

test('Jira: ADF table, panel and code boundaries stay distinct in the request', async () => {
  const cell = (value) => ({ type: 'tableCell', content: [paragraph(text(value))] });
  const { sent } = await checked(doc(
    { type: 'table', content: [{ type: 'tableRow', content: [cell('Input'), cell('Reef images')] }] },
    { type: 'panel', attrs: { panelType: 'info' }, content: [paragraph(text('Inspect tide pools'))] },
    { type: 'codeBlock', attrs: { language: 'python' }, content: [text('reef = scan()\nrecord(reef)')] },
  ));
  assert.equal(sent, summary + '\n\nInput\n| Reef images\n\nInspect tide pools\n\nreef = scan()\nrecord(reef)');
});

test('Jira: preserve visible emoji and their ADF fallback but not mention identity or service IDs', async () => {
  const { sent, rendered } = await checked(doc(paragraph(
    text('Survey lead '), { type: 'mention', attrs: { text: '@SkyTest', id: 'private-id' } },
    text(' '), { type: 'emoji', attrs: { shortName: ':whale:', text: '🐳' } },
    text(' '), { type: 'emoji', attrs: { shortName: ':reef:', id: 'site-emoji-id' } },
  )));
  assert.equal(sent, summary + '\n\nSurvey lead @person 🐳 :reef:');
  assert.doesNotMatch(rendered, /SkyTest|private-id|site-emoji-id/);
});

test('Jira: non-Latin description text survives the ADF and request round trip', async () => {
  const body = 'دراسة الشعاب المرجانية · 海の生物調査 · 산호초 관찰';
  const { sent } = await checked(doc(paragraph(text(body))));
  assert.equal(sent, summary + '\n\n' + body);
});

test('Jira: a 32k+ description is marked with an ellipsis without splitting a Unicode pair', async () => {
  const prefix = 'x'.repeat(8999 - summary.length - 2);
  const body = prefix + '🪸' + 'y'.repeat(24000) + 'unread suffix';
  const { sent, rendered } = await checked(doc(paragraph(text(body))));
  assert.ok(sent.isWellFormed(), 'the API must not receive a lone high surrogate');
  assert.equal(sent, summary + '\n\n' + prefix + '…');
  assert.match(rendered, /Part of the description was left out/);
  assert.doesNotMatch(rendered, /unread suffix/);
});

test('Jira: a complete emoji at the exact limit is not marked as truncated', async () => {
  const body = 'x'.repeat(9000 - summary.length - 4) + '🪸';
  const { sent, rendered } = await checked(doc(paragraph(text(body))));
  assert.equal(sent, summary + '\n\n' + body);
  assert.doesNotMatch(rendered, /Part of the description was left out/);
});

test('Jira: a literal ellipsis in a short description does not produce a warning', async () => {
  const { rendered } = await checked(doc(paragraph(text('Reef survey in progress…'))));
  assert.doesNotMatch(rendered, /Part of the description was left out/);
});

test('Jira: even a negative pre-check explains that later text was not read', async () => {
  const { reply, rendered, requests } = await openPanel({
    summary: 'Ocean samples', description: doc(paragraph(text('tide '.repeat(6700) + 'AI coral analysis'))),
  });
  assert.equal(reply.code, 'no_ai_described');
  assert.deepEqual(requests, []);
  assert.match(rendered, /Part of the description was left out/);
  assert.match(rendered, /Check anyway/);
});
