// Renders each panel state with the real components to preview/out/*.html (npm run preview).
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { ClassificationView } from '../src/frontend/components';
import { Heading, Stack, Text } from '@forge/react';
import { RegisterView } from '../src/frontend/register.jsx';
import { PageFeatures } from '../src/frontend/features/PageFeatures.jsx';
import { interactiveStates, previewDocument } from './states.js';

const fixture = (n) => JSON.parse(readFileSync(`${process.cwd()}/test/fixtures/${n}.json`));
const noop = () => {};
const state = (view, answers = {}) => ({ view, answers, answer: noop, retry: noop, startOver: noop, checkAnyway: noop, loading: false });
// Recorded engine answers, so that a banned practice and a provider look as they do in the products.
const recorded = (id) => {
  const { result } = JSON.parse(readFileSync(`${process.cwd()}/engine/native-oracle.json`)).cases.find((c) => c.id === id);
  return result.body ?? result;
};
const emotion = recorded('spike-5');
const prohibited = { ...emotion, verdict: { ...emotion.verdict, plain_label: 'Prohibited AI practice: emotion recognition at work (Article 5(1)(f))', why: 'Inferring the emotions of workers in the workplace is banned, except for medical or safety reasons.' } };
const states = {
  'high-risk': state({ kind: 'result', result: fixture('classified-high-risk') }, { role: 'deployer' }),
  question: state({ kind: 'question', result: fixture('needs-input-role') }),
  transparency: state({ kind: 'result', result: fixture('classified-chatbot') }),
  minimal: state({ kind: 'result', result: fixture('classified-minimal') }),
  loading: state({ kind: 'loading' }),
  empty: state({ kind: 'empty' }),
  'not-ai': state({ kind: 'not-ai', message: 'This page does not seem to describe an AI system, so there is nothing to check under the AI Act. If it does use AI, check it anyway or add what the AI does.' }),
  'non-english': state({ kind: 'question', result: fixture('needs-input-role'), notices: ['non_english'] }),
  prohibited: state({ kind: 'result', result: prohibited }),
  'possibly-prohibited': state({ kind: 'result', result: emotion }),
  'language-unsure': state({ kind: 'language-unsure', result: fixture('classified-minimal'), notices: ['non_english'] }),
  gpai: state({ kind: 'result', result: recorded('gpai-provider') }),
  'out-of-scope': state({ kind: 'result', result: fixture('classified-out-of-scope') }),
  'long-question': state({ kind: 'question', result: recorded('cv-sorter-no-ai') }),
  error: state({ kind: 'error', message: 'The ActPath API did not answer in time. Try again in a moment.', retryable: true }),
  permission: state({ kind: 'permission', title: 'You do not have permission', message: 'Ask your Jira or Confluence admin for access, then try again.', retryable: false }),
  'no-verdict': state({ kind: 'no-verdict' }),
  'not-real-use': state({ kind: 'result', result: fixture('classified-minimal'), notices: ['not_real_use'] }),
};
const out = `${process.cwd()}/preview/out/`;
mkdirSync(out, { recursive: true });
for (const [name, s] of Object.entries(states)) {
  const body = renderToStaticMarkup(
    <Stack space="space.200">
      <Stack space="space.050">
        <Heading as="h1" size="medium">EU AI Act check</Heading>
        <Text color="color.text.subtle">Page: CV ranking for recruiters</Text>
      </Stack>
      <ClassificationView state={s} kind="page"
        features={({ result, evidence }) => <PageFeatures state={s} result={result} evidence={evidence} saved={null} answers={s.answers} />} />
    </Stack>,
  );
  writeFileSync(`${out}${name}.html`, previewDocument(name, body));
}
for (const name of Object.keys(interactiveStates)) {
  writeFileSync(`${out}${name}.html`, previewDocument(name, '', { interactive: true, wide: /^(register|settings|setup)/.test(name) }));
}

// The Jira "AI Act register" global page, filled with the five Confluence demo pages and three work items.
const registerData = {
  ok: true,
  gateSettings: { gateEnabled: true, requireIndependentReviewer: true, requireCompliancePlan: true },
  jira: { ok: true, jql: 'aiActRisk IS NOT EMPTY ORDER BY aiActNextDeadline ASC, updated DESC', counts: { 'HIGH-RISK': 1, TRANSPARENCY: 1, MINIMAL: 1 }, issues: [
    { key: 'HR-12', summary: 'Rank incoming CVs for recruiters', riskLabel: 'HIGH-RISK', role: 'deployer', nextDeadline: '2027-12-02', classifiedOn: '2026-12-14', dutyDates: [{ date: '2025-02-02', count: 1 }, { date: '2027-12-02', count: 8 }] },
    { key: 'CS-40', summary: 'Customer support chatbot on the help centre', riskLabel: 'TRANSPARENCY', role: 'provider', nextDeadline: null, classifiedOn: '2026-12-14', dutyDates: [{ date: '2025-02-02', count: 1 }, { date: '2026-08-02', count: 2 }] },
    { key: 'OPS-7', summary: 'Spam filter for the shared inbox', riskLabel: 'MINIMAL', role: 'deployer', nextDeadline: null, classifiedOn: '2026-12-13' },
  ] },
  confluence: { ok: true, cql: 'actpathRisk IS NOT NULL', counts: { PROHIBITED: 1, 'HIGH-RISK': 2, TRANSPARENCY: 1, MINIMAL: 1 }, pages: [
    { id: '4128769', title: 'Agent wellbeing monitor', url: '#', riskLabel: 'PROHIBITED', role: 'deployer', nextDeadline: null, classifiedOn: '2026-12-14' },
    { id: '4063233', title: 'Candidate ranking service', url: '#', riskLabel: 'HIGH-RISK', role: 'deployer', nextDeadline: '2027-12-02', classifiedOn: '2026-12-14' },
    { id: '4161537', title: 'Loan pre-approval scoring', url: '#', riskLabel: 'HIGH-RISK', role: 'provider', nextDeadline: '2027-12-02', classifiedOn: '2026-12-14' },
    { id: '4096001', title: 'Customer support assistant', url: '#', riskLabel: 'TRANSPARENCY', role: 'provider', nextDeadline: null, classifiedOn: '2026-12-14' },
    { id: '4030487', title: 'Meeting notes summariser', url: '#', riskLabel: 'MINIMAL', role: 'deployer', nextDeadline: null, classifiedOn: '2026-12-14' },
  ] },
};
const registerBody = renderToStaticMarkup(<RegisterView risk={null} data={{ ...registerData, home: 'confluence' }} loading={false} onChoose={noop} onRetry={noop} />);
writeFileSync(`${out}register.html`, previewDocument('register', registerBody, { wide: true }));
const jiraRegisterBody = renderToStaticMarkup(
  <RegisterView risk={null} data={{ ...registerData, home: 'jira' }} loading={false} onChoose={noop} onRetry={noop} />,
);
writeFileSync(`${out}register-jira.html`, previewDocument('register-jira', jiraRegisterBody, { wide: true }));
const names = [...Object.keys(states), ...Object.keys(interactiveStates), 'register', 'register-jira'];
writeFileSync(`${out}states.json`, JSON.stringify(names));
console.log(names.join(' '));
