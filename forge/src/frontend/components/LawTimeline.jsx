// "Law timeline" on the AI Act register: every date on which EU AI Act duties start for the saved systems, drawn as
// steps that grow with the duties that apply. Choosing a step shows the register as it stands on that day ("as of").
import React, { useState } from 'react';
import { Box, DynamicTable, Icon, Inline, Link, Lozenge, Pressable, Stack, Text, xcss } from '@forge/react';
import { FactTile } from './FactTile.jsx';
import { lawStartsOn } from './lawDates.js';
import { Line } from './Line.jsx';
import { daysAway, eurlexUrlFor, formatDate, plural, riskRank, riskStyle } from './model.js';
import { lawTimeline } from './registerModel.js';
import { Section } from './Section.jsx';

const TALLEST = 96; // px, the bar of the day on which most duties apply
const frame = xcss({ borderWidth: 'border.width', borderStyle: 'solid', borderColor: 'color.border', borderRadius: 'radius.large', overflow: 'hidden' });
// Every date gets the same share of the frame, in one row as long as a date still fits on its line.
const column = (count, isChosen) => xcss({
  width: `${100 / count}%`,
  minWidth: '96px',
  flexGrow: 1,
  textAlign: 'start',
  paddingBlock: 'space.150',
  paddingInline: 'space.0',
  backgroundColor: isChosen ? 'color.background.selected' : 'elevation.surface',
  ':hover': { backgroundColor: isChosen ? 'color.background.selected.hovered' : 'elevation.surface.hovered' },
});
// A button centres its content: a full-height box keeps all bars on one ground line.
const fill = xcss({ height: '100%' });
const wide = xcss({ paddingInline: 'space.150' });
const narrow = xcss({ paddingInline: 'space.100' });
const air = (height) => xcss({ height: `${height}px` });
const bar = (height, isAhead) => xcss({
  height: `${height}px`,
  backgroundColor: isAhead ? 'color.background.accent.blue.subtler' : 'color.background.accent.blue.subtle',
  // A solid line for what applies already, a dashed one for what is still ahead.
  borderTopWidth: 'border.width.selected',
  borderTopStyle: isAhead ? 'dashed' : 'solid',
  borderTopColor: 'color.border.accent.blue',
});

const sentence = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;
/** One system by its name, several by their number: the table under the chart names them. */
const who = (starting) => (starting.length === 1 ? starting[0].row.short : plural(starting.length, 'system'));
/** Duties in words: "2 duties", "8+ duties" when some saved results do not count them, "Duties" when none does. */
const duties = (n, known) => (known ? plural(n, 'duty', 'duties') : n ? `${n}+ duties` : 'Duties');
const startOf = (next) => `${formatDate(next.date)}: ${next.duties === null ? 'duties' : plural(next.duties, 'duty', 'duties')} start for ${plural(next.systems.length, 'system')}`;

/**
 * One date: how many duties apply by then, as a bar and in words, and what starts that day.
 * @param {{ step: any, count: number, tallest: number, isChosen: boolean, onChoose: () => void }} props
 */
function Step({ step, count, tallest, isChosen, onChoose }) {
  const { applies, starting } = step;
  const law = lawStartsOn(step.date);
  const words = count > 5 ? narrow : wide;
  const height = tallest ? Math.max(4, Math.round((TALLEST * applies.duties) / tallest)) : 4;
  return (
    <Pressable xcss={column(count, isChosen)} onClick={onChoose} testId={`actpath-timeline-${step.date}`}>
      <Box xcss={fill}>
        <Box xcss={air(TALLEST - height)} />
        <Stack space="space.050">
          <Box xcss={words}>
            <Line weight="medium">{duties(applies.duties, applies.dutiesKnown)}</Line>
          </Box>
          <Box xcss={bar(height, step.isAhead)} />
          <Box xcss={words}>
            <Stack space="space.025">
              <Inline space="space.050" alignBlock="center">
                {isChosen ? <Icon glyph="check-mark" size="small" label="Chosen day:" color="color.icon.selected" /> : null}
                <Line weight="bold">{step.isToday ? 'Today' : formatDate(step.date)}</Line>
              </Inline>
              {law ? <Line size="small">{law}</Line> : null}
              <Line size="small" color="color.text.subtle">{step.isToday ? formatDate(step.date) : step.isAhead ? sentence(daysAway(step.days)) : 'Applies now'}</Line>
              {step.systems ? (
                <Line size="small" color="color.text.subtle">
                  {`${duties(step.duties, step.dutiesKnown)} ${step.isAhead ? 'start' : 'started'} for ${who(starting)}`}
                </Line>
              ) : null}
            </Stack>
          </Box>
        </Stack>
      </Box>
    </Pressable>
  );
}

const HEAD = (title) => ({ cells: [
  { key: 'system', content: 'AI system', isSortable: true, width: 50 },
  { key: 'risk', content: 'Risk', isSortable: true, width: 25 },
  { key: 'duties', content: title, isSortable: true, width: 25 },
] });
const systemRows = (starting) => starting.map(({ row, duties: n }) => ({
  key: row.id,
  cells: [
    { key: row.name.toLowerCase(), content: <Text maxLines={2}>{row.href ? <Link href={row.href}>{row.name}</Link> : row.name}</Text> },
    {
      key: `${String(riskRank(row.label)).padStart(2, '0')} ${row.name.toLowerCase()}`,
      content: <Inline><Lozenge appearance={riskStyle(row.label).appearance} isBold>{riskStyle(row.label).short}</Lozenge></Inline>,
    },
    { key: `n ${String(n ?? 0).padStart(4, '0')}`, content: <Text color={n === null ? 'color.text.subtle' : undefined}>{n === null ? 'Check again to count' : String(n)}</Text> },
  ],
}));

/** @param {{ rows: any[], today?: string }} props `rows` from `registerRows` */
export function LawTimeline({ rows, today = new Date().toISOString().slice(0, 10) }) {
  const { steps, systems, partial } = lawTimeline(rows, today);
  const [asOf, setAsOf] = useState(today);
  if (!steps.length) {
    return (
      <Section title="Law timeline" level="h2" size="small" testId="actpath-register-timeline">
        <Text>No saved check has a date yet. Dates appear here once a system with dated duties is checked and saved.</Text>
      </Section>
    );
  }
  const now = steps.find((step) => step.isToday) ?? steps[0];
  const day = steps.find((step) => step.date === asOf) ?? now;
  const tallest = Math.max(...steps.map((step) => step.applies.duties));
  const { applies } = day;
  const moreSystems = applies.systems - now.applies.systems;
  const moreDuties = applies.duties - now.applies.duties;
  const compared = (n) => (day.isToday ? null : n > 0 ? `${n}${applies.dutiesKnown ? '' : '+'} more than today` : n < 0 ? `${-n} fewer than today` : 'The same as today');

  return (
    <Section title="Law timeline" level="h2" size="small" testId="actpath-register-timeline"
      hint="How the duties of your systems grow on each date of the EU AI Act. Choose a date to see the register as of that day.">
      <Stack space="space.200">
        <Box xcss={frame}>
          <Inline alignBlock="stretch" shouldWrap>
            {steps.map((step) => <Step key={step.date} step={step} count={steps.length} tallest={tallest} isChosen={step === day} onChoose={() => setAsOf(step.date)} />)}
          </Inline>
        </Box>
        <Section title={day.isToday ? `As of today, ${formatDate(day.date)}` : `As of ${formatDate(day.date)}`} testId="actpath-register-asof">
          <Inline space="space.100" rowSpace="space.100" alignBlock="stretch" shouldWrap>
            <FactTile label="Systems with duties that apply" value={`${applies.systems} of ${systems}`} note={compared(moreSystems)} />
            <FactTile label="Duties that apply" value={applies.dutiesKnown ? String(applies.duties) : `${applies.duties}+`} note={compared(moreDuties)} />
            <FactTile label="Next change" value={applies.next ? sentence(daysAway(applies.next.days)) : 'None saved'}
              note={applies.next ? startOf(applies.next)
                : `No later date in the saved results ${day.isToday ? 'from today' : `after ${formatDate(day.date)}`}`} />
          </Inline>
          {day.starting.length ? (
            <DynamicTable head={HEAD(day.isToday ? 'Duties that apply' : day.isAhead ? 'Duties that start' : 'Duties that started')}
              rows={systemRows(day.starting)} rowsPerPage={5} label={`Systems on ${formatDate(day.date)}`} />
          ) : <Text>No duty of a saved system applies yet on this day.</Text>}
        </Section>
        <Stack space="space.025">
          <Inline space="space.075" rowSpace="space.025" shouldWrap>
            <Line size="small" color="color.text.subtle">Each system's dates come from its saved check. The AI Act sets them in:</Line>
            {['Article 111', 'Article 113'].map((article) => <Line key={article} size="small"><Link href={eurlexUrlFor(article)} openNewTab>{article}</Link></Line>)}
          </Inline>
          {partial ? (
            <Line size="small" color="color.text.subtle">Some results were saved before this view existed and show only their next date: check them again for their full timeline.</Line>
          ) : null}
        </Stack>
      </Stack>
    </Section>
  );
}
