import React from 'react';
import { Link, Stack, Text } from '@forge/react';
import { Section } from './Section.jsx';
import { VerdictTrace } from './VerdictTrace.jsx';
import { Article63 } from './Article63.jsx';
import { UnderstoodList } from './UnderstoodList.jsx';
import { Citations } from './Citations.jsx';
import { annexPointOf } from './model.js';
import { penaltyFor } from '../../legal/penalties.js';

/**
 * Everything behind the verdict: the steps that led to it with the text's words next to the law's, the Article 6(3)
 * guide, what was read from the text, the fine in full and the legal sources. Nothing here calls a resolver.
 * @param {{ result: any, answers?: any, evidence?: any, history?: any[], graph?: any, description?: string }} props
 */
export function WhyTab({ result, answers, evidence, history, graph, description }) {
  const penalty = result.penalty ?? penaltyFor(result.verdict);
  // The law's words for these points are already quoted in the steps, so the list below does not repeat them.
  const quoted = (result.verdict?.triggers ?? []).map((t) => annexPointOf(t?.provision)).filter(Boolean);
  return (
    <Stack space="space.300">
      <VerdictTrace result={result} evidence={evidence} history={history} graph={graph} description={description} />
      <Article63 guide={result.article_6_3} />
      <UnderstoodList system={result.system} evidence={evidence} answers={answers} quoted={quoted} />
      {penalty ? (
        <Section title="Maximum fine" testId="actpath-penalty">
          <Text as="span">{penalty.text}{' '}<Link href={penalty.url} openNewTab>{penalty.article}</Link></Text>
        </Section>
      ) : null}
      <Citations result={result} />
    </Stack>
  );
}
