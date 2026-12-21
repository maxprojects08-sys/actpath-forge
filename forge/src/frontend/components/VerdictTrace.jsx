import React, { useState } from 'react';
import { Button, Heading, Inline, Stack, Text } from '@forge/react';
import { ClassificationView } from './ResultView.jsx';
import { formatDate, GRAPH_CONTEXT_HEADING } from './model.js';

// data/ai_act.json, definition_art_3_point_3 and definition_art_3_point_4.
// Display a definition only if the final verdict itself cites it for the confirmed role.
const roleDefinition = { provider: 'Article 3(3)', deployer: 'Article 3(4)' };

function answerLinks(facts = {}, result) {
  const links = [];
  const definition = roleDefinition[facts.role];
  if (definition && facts.role === result.system?.role && result.verdict.legal_basis?.includes(definition)) {
    links.push(definition);
  }
  for (const point of result.system?.annex_iii_points ?? []) {
    if (point.title && facts.annex_iii_points?.includes(point.point_code)) links.push(point.title);
  }
  return links;
}

// Match only a literal quote unique to one labelled graph line, never a guess based on a topic.
// The issue and its linked sources can contain the same words. Neither raw input is displayed.
function graphLinks(label, description, triggers) {
  const parts = String(description ?? '').split(`\n\n${GRAPH_CONTEXT_HEADING}\n`);
  if (parts.length !== 2) return [];
  const lines = parts[1].split('\n');
  const prefix = `- ${label}: `;
  return triggers.filter(({ quote }) => {
    if (parts[0].includes(quote)) return false;
    const matches = lines.filter((line) => line.includes(quote));
    return matches.length === 1 && matches[0].startsWith(prefix) && matches[0].slice(prefix.length).includes(quote);
  }).map(({ provision }) => provision);
}

/** @param {{ result: any, history?: any[], graph?: any, description?: string }} props */
export function VerdictTrace({ result, history = [], graph, description }) {
  const [open, setOpen] = useState(false);
  const triggers = (result.verdict.triggers ?? []).filter((t) => t?.quote && t.provision);
  const basis = result.verdict.legal_basis ?? [];
  const rows = [];
  for (const { quote, provision } of triggers) rows.push({ text: `“${quote}”`, links: [provision] });
  for (const { question, option } of history) {
    rows.push({ text: `${question} Your answer: ${option.label}`, links: answerLinks(option.facts, result) });
  }
  for (const source of graph?.context?.used ?? []) {
    if (!source.label || !source.count) continue;
    rows.push({
      text: `Teamwork Graph: ${source.label} (${source.count})`,
      links: graphLinks(source.label, description, triggers),
    });
  }
  const date = result.provenance?.as_of;
  if (date) rows.push({ text: `Rules as of ${formatDate(date) ?? date}` });
  if (!rows.length && !basis.length) return null;
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        {open ? <Heading as="h3" size="xsmall">How we got this verdict</Heading> : null}
        <Button appearance="subtle" spacing="compact" isSelected={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide details' : 'How we got this verdict'}
        </Button>
      </Inline>
      {open ? (
        <Stack space="space.100" testId="actpath-verdict-trace">
          {rows.map(({ text, links }, index) => (
            <Text key={index}>{`${index + 1}. ${text}${links?.length ? ' → ' + links.join('; ') : ''}`}</Text>
          ))}
          {rows.some((row) => row.links?.length === 0) ? (
            <Text size="small">Some inputs have no separate article linked to them.</Text>
          ) : null}
          {!triggers.length && basis.length ? (
            <Text size="small">{`Legal basis for this verdict: ${basis.join('; ')}`}</Text>
          ) : null}
        </Stack>
      ) : null}
    </Stack>
  );
}

// Preserve the question and option exactly as shown. Only the original answer facts go to Forge.
/** @param {{ state: any, extraActions: any, features?: (shown: { result: any, evidence: any }) => any, guide?: any }} props */
export function IssueClassification({ state, extraActions, features, guide }) {
  const [history, setHistory] = useState([]);
  const answer = (option) => {
    const { id, question } = state.view.result.question;
    setHistory((previous) => [...previous.filter((item) => item.id !== id), { id, question, option }]);
    return state.answer(option);
  };
  const startOver = () => { setHistory([]); return state.startOver(); };
  const current = history.filter(({ option }) => Object.entries(option.facts ?? {}).every(([key, value]) =>
    JSON.stringify(state.answers[key]) === JSON.stringify(value)));
  return (
    <>
      <ClassificationView state={{ ...state, answer, startOver }} kind="issue" extraActions={extraActions} features={features} guide={guide} />
      {state.view.kind === 'result' ? (
        <VerdictTrace result={state.view.result} history={current} graph={state.response?.graph}
          description={state.response?.request?.description} />
      ) : null}
    </>
  );
}
