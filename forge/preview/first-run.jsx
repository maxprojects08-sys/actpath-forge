// Preview screens of a judge's first ten minutes: "Start here" in the register and the guided tour in the panel.
// states.js says how the browser runner reaches each one.
import React, { useEffect } from 'react';
import { GuidedTour } from '../src/frontend/components/GuidedTour.jsx';
import { SampleData } from '../src/frontend/components/SampleData.jsx';
import { SAMPLE_GUIDE } from '../src/frontend/components/sampleGuide.js';

const keys = Object.fromEntries(['epic', 'story', 'task', 'workplaceEmotion', 'loanScoring', 'modelProvider', 'spamFilter', 'payrollExport'].map((role, i) => [role, `AI-${i + 1}`]));
const tour = (role, fields = {}) => (
  <GuidedTour invoke={async () => ({ ok: true, dismissed: false, registerUrl: '#register', sample: { role, projectKey: 'AI', keys }, ...fields })} />
);
/** Presses the buttons with these labels, one after the other, to reach a state that takes more than one click. */
function Press({ labels, children }) {
  useEffect(() => {
    let left = [...labels];
    const timer = setInterval(() => {
      const button = [...document.querySelectorAll('button')].find((node) => node.textContent.trim() === left[0] && !node.disabled);
      if (button) { button.click(); left = left.slice(1); }
      if (!left.length) clearInterval(timer);
    }, 20);
    return () => clearInterval(timer);
  }, []);
  return children;
}

export const tourScreens = {
  'guided-tour': tour('epic'),
  'guided-tour-2': tour('workplaceEmotion'),
  'guided-tour-3': tour('task'),
  'guided-tour-4': tour('loanScoring'),
  'guided-tour-5': <Press labels={['Next: the AI Act register']}>{tour('loanScoring')}</Press>,
  'guided-tour-closed': tour('epic', { dismissed: true }),
  'guided-tour-other': tour('story'),
};

const projects = [{ key: 'AI', name: 'AI systems' }, { key: 'HR', name: 'People operations' }, { key: 'PLAT', name: 'Platform development' }];
const HEDGED = 'Potentially prohibited practice — Article 5';
const verdicts = { epic: ['HIGH-RISK'], loanScoring: ['HIGH-RISK'], modelProvider: ['GPAI'], spamFilter: ['MINIMAL'] };
const items = (saved = {}, left = SAMPLE_GUIDE) => left.map(({ role, title }) => ({
  role, key: keys[role], summary: title, created: true, owned: true,
  verdict: saved[role]?.[0] ?? null, plainLabel: saved[role]?.[1] ?? null, check: Boolean(verdicts[role]) && !saved[role],
}));
const never = () => new Promise(() => {});
const samples = (answers) => (
  <SampleData onCreated={() => {}} invoke={async (key, payload) => {
    const answer = key === 'createSampleData' && payload?.role ? answers.check?.(payload.role) : answers[key];
    if (typeof answer === 'function') return answer(payload);
    return { ok: true, ...(answer ?? {}) };
  }} />
);
const start = { sampleProjects: { projects, samples: null } };
const created = { createSampleData: { projectKey: 'AI', items: items(), failed: [] }, check: (role) => ({ role, verdict: verdicts[role][0] }) };
const existing = (saved) => ({ sampleProjects: { projects, samples: { projectKey: 'AI', items: items(saved) } } });

export const sampleScreens = {
  'register-start': samples(start),
  'register-start-loading': samples({ sampleProjects: never }),
  'register-start-no-project': samples({ sampleProjects: { projects: [], samples: null } }),
  'register-start-pick': samples(existing(verdicts)),
  'register-start-creating': samples({ ...start, createSampleData: never }),
  'register-start-checking': samples({ ...start, ...created, check: (role) => (['epic', 'spamFilter'].includes(role) ? { verdict: verdicts[role][0] } : never) }),
  'register-start-done': samples({ ...start, ...created }),
  'register-start-partial': samples({
    ...start, ...created,
    createSampleData: {
      projectKey: 'AI', items: items().filter(({ role }) => role !== 'spamFilter'),
      failed: [{ role: 'spamFilter', summary: 'Internal email spam filter', reason: 'Jira did not answer. Try again in a moment.' }],
    },
    check: (role) => (role === 'modelProvider' ? () => ({ ok: false, code: 'api_timeout', retryable: true, error: 'No answer in time.' }) : { verdict: verdicts[role][0] }),
  }),
  'register-start-error': samples({ ...start, createSampleData: () => ({ ok: false, code: 'invalid_input', retryable: false, error: 'Jira did not accept "Hiring assistant": Customer impact is required. Choose another project, or ask an admin of this one.' }) }),
  'register-start-existing': samples(existing({ ...verdicts, workplaceEmotion: ['PROHIBITED', HEDGED] })),
  'register-start-finished': samples(existing({ ...verdicts, workplaceEmotion: ['PROHIBITED', HEDGED], task: ['TRANSPARENCY'] })),
  'register-start-confirm': samples(existing(verdicts)),
  'register-start-removed': (
    <Press labels={['Remove the samples', 'Remove the samples']}>
      {samples({
        ...existing(verdicts),
        resetSampleData: { projectKey: 'AI', deleted: Object.values(keys).slice(1), skipped: [{ role: 'epic', key: 'AI-1', summary: 'Hiring assistant', reason: 'It has sub-tasks, so ActPath left it and them alone.' }] },
      })}
    </Press>
  ),
};
