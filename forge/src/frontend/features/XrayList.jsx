// The findings of the backlog X-ray: per work item the verdict, the words that decided it and the article behind it.
import React, { useState } from 'react';
import { Box, Button, Inline, Link, Lozenge, Stack, Strong, Text, xcss } from '@forge/react';
import { eurlexUrlFor, plural, riskStyle } from '../components/model.js';
import { answerButtons, canAdd, lineOf, meaningOf, roleSentence } from './xrayModel.js';

const SHOWN = 8;
const OTHERS_SHOWN = 60;

const card = xcss({
  backgroundColor: 'elevation.surface', borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid',
  borderRadius: 'radius.medium', padding: 'space.150',
});
const stripe = (color) => xcss({ width: '4px', minHeight: '100%', borderRadius: 'radius.full', backgroundColor: color });
const stripes = {
  PROHIBITED: stripe('color.background.danger.bold'), 'POSSIBLY PROHIBITED': stripe('color.background.danger.bold'),
  'HIGH-RISK': stripe('color.background.warning.bold'), GPAI: stripe('color.background.discovery.bold'),
  TRANSPARENCY: stripe('color.background.information.bold'), open: stripe('color.background.neutral.bold'), low: stripe('color.background.success.bold'),
};

const browseUrl = (key) => `/browse/${encodeURIComponent(key)}`;
/** The part of a provision EUR-Lex can open: "Annex III point 4(a)" and "Article 50(1)" both have an anchor there. */
const lawUrl = (provision) => eurlexUrlFor(provision);

/** The work item's own words, with the ones that decided in bold. */
function Quote({ quote }) {
  return <Text>{'“'}{quote.before}<Strong>{quote.phrase}</Strong>{quote.after}{'”'}</Text>;
}

/**
 * One finding. An open question is answered right here; the server then checks the work item again with the answer.
 * @param {{ item: any, busy: boolean, adding: boolean, live: boolean, onAnswer: (facts: any) => void, onAdd: () => void }} props
 */
function Finding({ item, busy, adding, live, onAnswer, onAdd }) {
  const line = lineOf(item);
  const open = item.outcome === 'question';
  const style = open ? { appearance: 'default', short: 'Needs your answer' } : riskStyle(line?.key);
  const url = lawUrl(item.quote?.provision);
  const asks = item.saved ? [] : answerButtons(item);
  const question = open ? item.question : roleSentence(item);
  return (
    <Box xcss={card} testId="xray-finding">
      <Inline space="space.150" alignBlock="stretch">
        <Box xcss={open ? stripes.open : stripes[line?.key] ?? stripes.low} />
        <Stack space="space.075" grow="fill">
          <Inline space="space.100" rowSpace="space.050" alignBlock="center" spread="space-between" shouldWrap>
            <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap>
              <Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge>
              <Link href={browseUrl(item.key)} openNewTab><Strong>{`${item.key} ${item.summary}`}</Strong></Link>
              {item.saysAi === false ? <Lozenge appearance="new">Never says AI</Lozenge> : null}
            </Inline>
            {item.saved ? <Lozenge appearance="success">In the register</Lozenge> : null}
            {!live && canAdd(item) ? (
              <Button spacing="compact" isDisabled={busy || adding} onClick={onAdd}>{adding ? 'Adding…' : 'Add to the register'}</Button>
            ) : null}
          </Inline>
          {item.quote ? <Quote quote={item.quote} /> : null}
          <Text size="small" color="color.text.subtle">
            {item.quote ? <>{url ? <Link href={url} openNewTab>{item.quote.provision}</Link> : item.quote.provision}{' · '}</> : null}
            {meaningOf(item)}
          </Text>
          {question ? (
            <Inline space="space.100" rowSpace="space.075" alignBlock="center" shouldWrap>
              <Text size="small">{question}</Text>
              {live ? null : asks.map(({ label, facts }) => (
                <Button key={label} spacing="compact" isDisabled={busy} onClick={() => onAnswer(facts)}>{label}</Button>
              ))}
              {!live && !asks.length && open ? <Link href={browseUrl(item.key)} openNewTab>Answer in the work item</Link> : null}
            </Inline>
          ) : null}
          {item.problem ? <Text size="small" color="color.text.danger">{item.problem}</Text> : null}
        </Stack>
      </Inline>
    </Box>
  );
}

/**
 * The findings, eight at a time. While a run is going (`live`) rows only appear at the end, so nothing jumps.
 * @param {{ items: any[], active: string[], adding: string[], live: boolean, onAnswer: (key: string, facts: any) => void, onAdd: (key: string) => void }} props
 */
export function XrayList({ items, active, adding, live, onAnswer, onAdd }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <Stack space="space.100">
      {shown.map((item) => (
        <Finding key={item.key} item={item} live={live} busy={active.includes(item.key)} adding={adding.includes(item.key)}
          onAnswer={(facts) => onAnswer(item.key, facts)} onAdd={() => onAdd(item.key)} />
      ))}
      {items.length > SHOWN ? (
        <Inline><Button appearance="subtle" onClick={() => setAll(!all)}>{all ? `Show the first ${SHOWN}` : `Show all ${items.length}`}</Button></Inline>
      ) : null}
    </Stack>
  );
}

/** The work items that mention AI and are no finding: out of the way, but never hidden. @param {{ items: any[] }} props */
export function XrayOthers({ items }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <Stack space="space.075">
      <Inline>
        <Button appearance="subtle" spacing="compact" isSelected={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide the others' : `See ${plural(items.length, 'work item')} with only general duties`}
        </Button>
      </Inline>
      {open ? (
        <Stack space="space.050" testId="xray-others">
          {items.slice(0, OTHERS_SHOWN).map(({ key, summary }) => (
            <Text key={key} size="small"><Link href={browseUrl(key)} openNewTab>{`${key} ${summary}`}</Link></Text>
          ))}
          {items.length > OTHERS_SHOWN ? <Text size="small" color="color.text.subtle">{`And ${items.length - OTHERS_SHOWN} more.`}</Text> : null}
        </Stack>
      ) : null}
    </Stack>
  );
}
