// The findings of the backlog X-ray: per work item the verdict, the words that decided it and the article behind it.
import React, { useState } from 'react';
import { Box, Button, Em, Inline, Link, Lozenge, Stack, Strong, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { plural, riskStyle } from '../components/model.js';
import { answerButtons, canAdd, lawOf, lineOf, meaningOf } from './xrayModel.js';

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

/** What a person can do with a finding: answer the open question here, or add the result to the register. */
function Actions({ item, busy, adding, onAnswer, onAdd }) {
  if (item.saved) return <Lozenge appearance="success">In the register</Lozenge>;
  if (canAdd(item)) return onAdd && <Button spacing="compact" isDisabled={busy || adding} onClick={onAdd}>{adding ? 'Adding…' : 'Add to the register'}</Button>;
  const answers = answerButtons(item);
  if (!answers.length) return item.outcome === 'question' ? <Link href={browseUrl(item.key)} openNewTab>Answer in the work item</Link> : null;
  // An open question stands in front of its answers already (Finding); who builds the AI is asked only here.
  const asksWho = item.outcome !== 'question' && answers.some(({ facts }) => facts?.role);
  return (
    <Inline space="space.075" rowSpace="space.075" alignBlock="center" shouldWrap>
      {asksWho ? <BoxedText size="small" weight="semibold">Who builds it?</BoxedText> : null}
      {answers.map(({ label, facts }) => <Button key={label} spacing="compact" isDisabled={busy} onClick={() => onAnswer(facts)}>{label}</Button>)}
    </Inline>
  );
}

/**
 * One finding: the verdict, the work item's own words with the ones that decided in bold, and the law's words.
 * @param {{ item: any, busy: boolean, adding: boolean, live: boolean, onAnswer: (facts: any) => void, onAdd: (() => void) | null }} props
 */
function Finding({ item, busy, adding, live, onAnswer, onAdd }) {
  const line = lineOf(item);
  const open = item.outcome === 'question';
  const style = open ? { appearance: 'default', short: 'Needs your answer' } : riskStyle(line?.key ?? 'MINIMAL');
  const law = lawOf(item);
  const actions = live ? null : <Actions item={item} busy={busy} adding={adding} onAnswer={onAnswer} onAdd={onAdd} />;
  return (
    <Box xcss={card} testId="xray-finding">
      <Inline space="space.150" alignBlock="stretch">
        <Box xcss={open ? stripes.open : stripes[line?.key] ?? stripes.low} />
        <Stack space="space.075" grow="fill">
          <Inline space="space.100" rowSpace="space.075" alignBlock="center" spread="space-between" shouldWrap>
            <Inline space="space.100" rowSpace="space.050" alignBlock="center" shouldWrap>
              <Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge>
              <Link href={browseUrl(item.key)} openNewTab><Strong>{`${item.key} ${item.summary}`}</Strong></Link>
              {item.saysAi === false ? <Lozenge appearance="new">Never says AI</Lozenge> : null}
            </Inline>
            {open ? null : actions}
          </Inline>
          {item.quote ? <BoxedText>{'“'}{item.quote.before}<Strong>{item.quote.phrase}</Strong>{item.quote.after}{'”'}</BoxedText> : null}
          {open ? (
            <Inline space="space.100" rowSpace="space.075" alignBlock="center" shouldWrap>
              <BoxedText weight="semibold">{item.question}</BoxedText>
              {actions}
            </Inline>
          ) : null}
          <BoxedText size="small">
            <Strong>{meaningOf(item)}</Strong>{item.titleOnly ? ' Only a title to go on.' : null}
            {law ? <>{' '}{law.url ? <Link href={law.url} openNewTab>{law.provision}</Link> : law.provision}</> : null}
            {law?.text ? <>{': '}<Em>{`“${law.text}”`}</Em></> : null}
          </BoxedText>
          {item.problem ? <BoxedText size="small" color="color.text.danger">{item.problem}</BoxedText> : null}
        </Stack>
      </Inline>
    </Box>
  );
}

/**
 * The findings, eight at a time. While a run is going (`live`) rows only appear at the end, so nothing jumps.
 * Without `onAdd` there is no register to add a finding to.
 * @param {{ items: any[], active: string[], adding: string[], live: boolean, onAnswer: (key: string, facts: any) => void, onAdd: ((key: string) => void) | null }} props
 */
export function XrayList({ items, active, adding, live, onAnswer, onAdd }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <Stack space="space.100">
      {shown.map((item) => (
        <Finding key={item.key} item={item} live={live} busy={active.includes(item.key)} adding={adding.includes(item.key)}
          onAnswer={(facts) => onAnswer(item.key, facts)} onAdd={onAdd && (() => onAdd(item.key))} />
      ))}
      {items.length > SHOWN ? (
        <Inline><Button appearance="subtle" spacing="compact" onClick={() => setAll(!all)}>{all ? `Show the first ${SHOWN}` : `Show all ${items.length}`}</Button></Inline>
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
          {items.slice(0, OTHERS_SHOWN).map(({ key, summary, titleOnly }) => (
            <BoxedText key={key} size="small"><Link href={browseUrl(key)} openNewTab>{`${key} ${summary}`}</Link>{titleOnly ? ' (only a title to go on)' : null}</BoxedText>
          ))}
          {items.length > OTHERS_SHOWN ? <BoxedText size="small" color="color.text.subtle">{`And ${items.length - OTHERS_SHOWN} more.`}</BoxedText> : null}
        </Stack>
      ) : null}
    </Stack>
  );
}
