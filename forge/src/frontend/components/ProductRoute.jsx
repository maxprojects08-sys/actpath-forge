import React, { useState } from 'react';
import { Button, Em, Label, Link, SectionMessage, Select, Stack, Text } from '@forge/react';
import { productGuide } from '../../legal/productRoute.js';

/** @param {{ result: any, onAnswer?: (option: any) => any, isBusy?: boolean }} props */
export function ProductRoute({ result, onAnswer, isBusy }) {
  const [expanded, setExpanded] = useState(false);
  const guide = productGuide(result.product_route);
  if (!guide) {
    const verdict = result.verdict;
    const product = /\bAnnex I\b/.test(verdict?.plain_label) ||
      verdict?.legal_basis?.some((entry) => /Article 6\(1\).*\bAnnex I\b/.test(entry));
    if (!product || verdict.label !== 'HIGH-RISK' || !onAnswer) return null;
    return (
      <Button isDisabled={isBusy} onClick={() => onAnswer({ facts: { annex_i_act: 'check' } })}>
        Check the Annex I product law
      </Button>
    );
  }
  return (
    <SectionMessage appearance="information" title={guide.heading} testId="actpath-product-law">
      <Stack space="space.100">
        {guide.act ? <Link href={guide.url} openNewTab>{guide.act}</Link> : null}
        <Text>{guide.description}</Text>
        {guide.date ? (guide.dateUrl
          ? <Link href={guide.dateUrl} openNewTab>{guide.date}</Link>
          : <Text>{guide.date}</Text>) : null}
        {guide.quotes.length ? (
          <Button appearance="subtle" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Hide legal text' : 'Read the exact legal text'}
          </Button>
        ) : null}
        {expanded ? guide.quotes.map((quote) => (
          <Stack key={quote.article} space="space.050">
            <Link href={quote.url} openNewTab>{quote.article}</Link>
            <Text size="small"><Em>{quote.text}</Em></Text>
          </Stack>
        )) : null}
      </Stack>
    </SectionMessage>
  );
}

/** Ask once, with no law selected on the user's behalf. */
export function ProductQuestion({ question, onAnswer, isBusy }) {
  const [selected, setSelected] = useState('');
  const options = [{ label: 'Choose a law or “Not sure”', value: '' }, ...question.options];
  const choice = options.find((item) => item.value === selected);
  return (
    <Stack space="space.100">
      <Label labelFor="actpath-product-choice">{question.question}</Label>
      <Select inputId="actpath-product-choice" value={choice} options={options} isDisabled={isBusy}
        onChange={(option) => setSelected(option?.value ?? '')} />
      <Button appearance="primary" isDisabled={isBusy || !choice?.facts} onClick={() => onAnswer?.(choice)}>Continue</Button>
    </Stack>
  );
}
