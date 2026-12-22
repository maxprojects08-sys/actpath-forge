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
for (const [name, { wide = /^(register|settings|setup)/.test(name) }] of Object.entries(interactiveStates)) {
  writeFileSync(`${out}${name}.html`, previewDocument(name, '', { interactive: true, wide }));
}

// The "AI Act register" global pages in every load state (Jira home unless the name says otherwise).
for (const [name, props] of Object.entries(registerStates)) {
  writeFileSync(`${out}${name}.html`, previewDocument(name, renderToStaticMarkup(<RegisterView {...props} onChoose={noop} onRetry={noop} />), { wide: true }));
}
const names = [...Object.keys(states), ...Object.keys(interactiveStates), ...Object.keys(registerStates)];
writeFileSync(`${out}states.json`, JSON.stringify(names));
console.log(names.join(' '));
