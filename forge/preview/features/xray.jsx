// Preview screens of "X-ray my backlog", by the names in xray.states.js. The data are Atlassian's sample work items and
// the demo texts, checked by the real code of src/xray against the real engine (test/fixtures/xray-run.json).
import React from 'react';
import { Xray } from '../../src/frontend/features/Xray.jsx';
import { savedSummary, worstFirst } from '../../src/frontend/features/xrayModel.js';
import fixture from '../../test/fixtures/xray-run.json';

const { start, results, followUps } = fixture;
const byKey = Object.fromEntries(results.map((item) => [item.key, item]));
const isFinding = ({ outcome }) => outcome === 'finding' || outcome === 'question';
const pick = (keys) => Object.fromEntries(keys.map((key) => [key, byKey[key]]));
const all = start.candidates.map(({ key }) => key);
const info = Object.fromEntries(start.candidates.map((candidate) => [candidate.key, candidate]));
const ordered = (list) => worstFirst(list.map((item) => ({ ...info[item.key], ...item }))).map(({ key }) => key);
const base = { total: start.total, candidates: start.candidates, nextPageToken: null };

/** Answers like the app does, a little faster than a real site, so a run can be watched and filmed. */
const live = async (key, payload) => {
  await new Promise((resolve) => { setTimeout(resolve, key === 'xrayStart' ? 600 : 180 + Math.random() * 180); });
  if (key === 'xrayStart') return start;
  if (key === 'xraySave') return { ok: true, results: payload.items.map((item) => ({ key: item.key, outcome: 'saved' })) };
  if (payload.facts) return { ok: true, results: [followUps[`${payload.keys[0]} ${JSON.stringify(payload.facts)}`]] };
  return { ok: true, results: payload.keys.map((item) => byKey[item]) };
};

const quiet = all.filter((key) => !isFinding(byKey[key]));
const running = pick(['HR-214', 'HR-209', 'SHOP-431', ...quiet.slice(0, 21)]);
const screen = (initial, invoke = live) => <Xray onReload={() => {}} invoke={invoke} initial={initial} />;
const done = { ...base, phase: 'done', results: pick(all), order: ordered(results.filter(isFinding)), target: all.length, seconds: 9 };

// "Add all" after one work item could not be written.
const answers = ['HR-214', 'HR-209', 'HR-187', 'SHOP-431', 'SHOP-402'].map((key) => (key === 'HR-187'
  ? { key, outcome: 'failed', reason: 'You do not have permission to save the result on HR-187.' } : { key, outcome: 'saved' }));
const savedNow = Object.fromEntries(answers.filter(({ outcome }) => outcome === 'saved').map(({ key }) => [key, { ...byKey[key], saved: true }]));

export const screens = {
  'xray-closed': screen(),
  'xray-running': screen({ ...base, phase: 'checking', results: running, target: all.length, active: all.filter((key) => !running[key]).slice(0, 8) }),
  'xray-done': screen(done),
  'xray-nothing': screen({ ...base, phase: 'done', candidates: start.candidates.filter(({ key }) => !isFinding(byKey[key])), results: pick(quiet), target: quiet.length, seconds: 8 }),
  'xray-confirm': screen(done),
  'xray-added': screen({ ...done, results: { ...done.results, ...savedNow }, added: savedSummary(answers) }),
  // Stopped by hand on a large site, where Jira has more pages to read.
  'xray-stopped': screen({ ...base, phase: 'stopped', results: running, order: ordered(Object.values(running).filter(isFinding)), target: all.length, seconds: 4, nextPageToken: 'more', unread: 240 }),
  'xray-error': screen(undefined, async () => ({ ok: false, code: 'site_error', retryable: true, error: 'Jira could not search the work items (HTTP 503).' })),
  'xray-live': screen(),
};
