// Renders each panel state with the real components to preview/out/*.html (npm run preview).
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { ClassificationView } from '../src/frontend/components';
import { Heading, Stack, Text } from '@forge/react';
import { RegisterView } from '../src/frontend/register.jsx';
import { PageFeatures } from '../src/frontend/features/PageFeatures.jsx';
import { registerStates } from './register-states.js';
import { interactiveStates, previewDocument } from './states.js';

const fixture = (n) => JSON.parse(readFileSync(`${process.cwd()}/test/fixtures/${n}.json`));
const noop = () => {};
const state = (view, answers = {}) => ({ view, answers, answer: noop, retry: noop, startOver: noop, checkAnyway: noop, loading: false });
const highRisk = fixture('classified-high-risk');
const prohibited = { ...highRisk, verdict: { ...highRisk.verdict, label: 'PROHIBITED', plain_label: 'Prohibited AI practice: emotion recognition at work (Article 5(1)(f))', why: 'Inferring the emotions of workers in the workplace is banned, except for medical or safety reasons.' } };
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
  'possibly-prohibited': state({ kind: 'result', result: { ...prohibited, verdict: { ...prohibited.verdict, label: 'POSSIBLY PROHIBITED', plain_label: 'Possibly prohibited' } } }),
  'language-unsure': state({ kind: 'language-unsure', result: fixture('classified-minimal'), notices: ['non_english'] }),
  error: state({ kind: 'error', message: 'The ActPath API did not answer in time. Try again in a moment.', retryable: true }),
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
  writeFileSync(`${out}${name}.html`, previewDocument(name, '', { interactive: true, wide: name.startsWith('register') }));
}

// The "AI Act register" global pages in every load state (Jira home unless the name says otherwise).
for (const [name, props] of Object.entries(registerStates)) {
  writeFileSync(`${out}${name}.html`, previewDocument(name, renderToStaticMarkup(<RegisterView {...props} onChoose={noop} onRetry={noop} />), { wide: true }));
}
const names = [...Object.keys(states), ...Object.keys(interactiveStates), ...Object.keys(registerStates)];
writeFileSync(`${out}states.json`, JSON.stringify(names));
console.log(names.join(' '));
