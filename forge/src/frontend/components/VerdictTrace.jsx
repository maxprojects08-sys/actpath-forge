import React from 'react';
import { Badge, Box, Em, Inline, Link, Stack, Text, xcss } from '@forge/react';
import { Section } from './Section.jsx';
import { formatDate, GRAPH_CONTEXT_HEADING, lawQuote, leadTrigger, quotedWords } from './model.js';

const step = xcss({ width: '100%' });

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

/**
 * How the verdict was reached, as numbered steps: the words in the text and the provision they led to (with the law's
 * own words under them), the answers given, the linked work that was read, and the day the rules are from.
 * `evidence` is the text that was read, so that words that are only in linked work are not called the item's own.
 * @param {{ result: any, evidence?: any, history?: any[], graph?: any, description?: string }} props
 */
export function VerdictTrace({ result, evidence, history = [], graph, description }) {
  // The words behind the verdict itself come first, also when the answer lists another duty before them.
  const lead = leadTrigger(result.verdict);
  const triggers = (result.verdict?.triggers ?? []).filter((t) => t?.quote && t.provision)
    .sort((a, b) => Number(b === lead) - Number(a === lead));
  const basis = result.verdict?.legal_basis ?? [];
  const rows = [];
  for (const trigger of triggers) {
    const { words, linked } = quotedWords(trigger, evidence);
    rows.push({ text: `${linked ? 'Linked work' : 'The text'} says “…${words}…”`, links: [trigger.provision], law: lawQuote(trigger.provision), testId: 'actpath-trigger' });
  }
  for (const { question, option } of history) {
    rows.push({ text: `${question} Your answer: ${option.label}`, links: answerLinks(option.facts, result) });
  }
  for (const source of graph?.context?.used ?? []) {
    if (!source.label || !source.count) continue;
    const fromJira = graph.context.sources?.find(({ id }) => id === source.id)?.via === 'jira';
    rows.push({
      text: `${fromJira ? 'Jira' : 'Teamwork Graph'}: ${source.label} (${source.count})`,
      links: graphLinks(source.label, description, triggers),
      note: 'Read as context',
    });
  }
  const date = result.provenance?.as_of;
  if (date) rows.push({ text: `Rules as of ${formatDate(date) ?? date}` });
  if (!rows.length && !basis.length && !result.verdict?.why) return null;
  return (
    <Section title="How we got this verdict" hint={result.verdict?.why} testId="actpath-verdict-trace">
      <Stack space="space.150">
        {rows.map(({ text, links, law, note, testId }, index) => (
          <Inline key={index} space="space.100" alignBlock="start">
            <Badge>{index + 1}</Badge>
            <Box xcss={step}>
              <Stack space="space.050">
                <Text as="span" testId={testId}>{`${text}${links?.length ? ` → ${links.join('; ')}` : note ? `. ${note}.` : ''}`}</Text>
                {law ? (
                  // Your words next to the law's words: the match can be checked against the official text at a glance.
                  <Text as="span" size="small" color="color.text.subtle" testId="actpath-law-quote">
                    {'The law: '}<Em>{`“${law.text}”`}</Em>{' '}<Link href={law.url} openNewTab>EUR-Lex</Link>
                  </Text>
                ) : null}
              </Stack>
            </Box>
          </Inline>
        ))}
        {!triggers.length && basis.length ? (
          <Text as="span" size="small" color="color.text.subtle">{`Legal basis for this verdict: ${basis.join('; ')}`}</Text>
        ) : null}
      </Stack>
    </Section>
  );
}
