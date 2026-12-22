// "Law timeline" on the AI Act register: every date on which the saved systems' EU AI Act duties apply, and the
// register as it stands on a chosen day ("as of"), so a team can see what changes for which system and when.
import React, { useState } from 'react';
import { Box, DynamicTable, Heading, Inline, Label, Lozenge, Select, Stack, Text, xcss } from '@forge/react';
import { daysAway, formatDate, plural, registerTimeline, timelineAsOf } from './model.js';

const tile = xcss({
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
  borderRadius: 'radius.medium',
  padding: 'space.150',
  minWidth: '160px',
});

const names = (list, max = 4) => `${list.slice(0, max).join(', ')}${list.length > max ? ` and ${list.length - max} more` : ''}`;

/** @param {{ jira: any, confluence: any, today?: string }} props */
export function LawTimeline({ jira, confluence, today = new Date().toISOString().slice(0, 10) }) {
  const timeline = registerTimeline(jira, confluence, today);
  const [asOf, setAsOf] = useState(today);
  if (!timeline.dates.length) return null;

  const options = [
    { label: `Today (${formatDate(today)})`, value: today },
    ...timeline.dates.filter((d) => d.date !== today).map((d) => ({
      label: `${formatDate(d.date)}${d.date < today ? ' (passed)' : ''}`, value: d.date,
    })),
  ];
  const view = timelineAsOf(timeline, asOf);
  const isToday = asOf === today;
  const on = isToday ? 'Today' : `On ${formatDate(asOf)}`;

  const rows = timeline.dates.map((d) => ({
    key: d.date,
    cells: [
      { key: d.date, content: <Text weight={d.date === asOf ? 'bold' : undefined}>{formatDate(d.date)}</Text> },
      {
        key: `${d.date <= asOf ? 'a' : 'b'} ${d.date}`,
        content: d.date <= asOf
          ? <Inline><Lozenge appearance={d.date <= today ? 'inprogress' : 'moved'}>{d.date <= today ? 'Applies now' : `Applies ${on.toLowerCase()}`}</Lozenge></Inline>
          : <Text>{daysAway(d.days)}</Text>,
      },
      { key: `s${String(d.systems.length).padStart(4, '0')} ${d.date}`, content: <Text>{names(d.systems)}</Text> },
      { key: `n${String(d.duties).padStart(4, '0')} ${d.date}`, content: <Text>{d.dutiesKnown ? String(d.duties) : (d.duties ? `${d.duties}+` : 'Not saved')}</Text> },
    ],
  }));

  return (
    <Stack space="space.150" testId="actpath-register-timeline">
      <Inline space="space.100" alignBlock="center">
        <Heading as="h2" size="small">Law timeline</Heading>
        <Lozenge>{plural(timeline.dates.length, 'date')}</Lozenge>
      </Inline>
      <Text>When each system's EU AI Act duties start. Pick a day to see the register as it will stand then.</Text>
      <Stack space="space.050">
        <Label labelFor="actpath-register-asof">Show the register as of</Label>
        <Select
          inputId="actpath-register-asof"
          options={options}
          value={options.find((o) => o.value === asOf)}
          onChange={(option) => setAsOf(option?.value ?? today)}
        />
      </Stack>
      <Inline space="space.150" shouldWrap testId="actpath-register-asof-tiles">
        <Box xcss={tile}>
          <Stack space="space.075">
            <Text weight="medium">Systems with duties that apply</Text>
            <Text size="large" weight="bold">{`${view.systems} of ${timeline.systems}`}</Text>
            <Text size="small" color="color.text.subtle">{on}</Text>
          </Stack>
        </Box>
        <Box xcss={tile}>
          <Stack space="space.075">
            <Text weight="medium">Duties that apply</Text>
            <Text size="large" weight="bold">{view.dutiesKnown ? String(view.duties) : `${view.duties}+`}</Text>
            <Text size="small" color="color.text.subtle">{`${on}, across all saved systems`}</Text>
          </Stack>
        </Box>
        <Box xcss={tile}>
          <Stack space="space.075">
            <Text weight="medium">Next change</Text>
            <Text size="large" weight="bold">{view.next ? daysAway(view.next.days) : 'None saved'}</Text>
            <Text size="small" color="color.text.subtle">
              {view.next
                ? `${formatDate(view.next.date)}: ${view.next.duties === null ? 'duties' : plural(view.next.duties, 'duty', 'duties')} for ${names(view.next.systems, 3)}`
                : `No later date in the saved results ${isToday ? 'from today' : `after ${formatDate(asOf)}`}`}
            </Text>
          </Stack>
        </Box>
      </Inline>
      <DynamicTable
        head={{ cells: [
          { key: 'date', content: 'Date', isSortable: true },
          { key: 'when', content: 'When', isSortable: true },
          { key: 'systems', content: 'Systems', isSortable: true },
          { key: 'duties', content: 'Duties starting', isSortable: true },
        ] }}
        rows={rows}
        rowsPerPage={10}
      />
      <Text size="small" color="color.text.subtle">
        {`Dates come from each saved check, under the law as ActPath knows it.${timeline.partial ? ' Some results were saved before this view existed and show only their next date: check them again for their full timeline.' : ''}`}
      </Text>
    </Stack>
  );
}
