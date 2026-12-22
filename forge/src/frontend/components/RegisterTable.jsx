import React from 'react';
import { DynamicTable, Icon, Inline, Link, Lozenge, Stack } from '@forge/react';
import { Line } from './Line.jsx';
import { daysAway, formatDate, riskRank, riskStyle } from './model.js';

const HEAD = { cells: [
  { key: 'item', content: 'AI system', isSortable: true, width: 33 },
  { key: 'risk', content: 'Risk', isSortable: true, width: 22 },
  { key: 'role', content: 'Your role', isSortable: true, width: 18 },
  { key: 'next', content: 'Next date', isSortable: true, width: 14 },
  { key: 'checked', content: 'Checked', isSortable: true, width: 13 },
] };

const ROLES = {
  provider: ['Provider', 'You build it or have it built'],
  deployer: ['Deployer', 'You use it'],
};
const REVIEWS = {
  reviewed: { text: 'Reviewed', appearance: 'success' },
  stale: { text: 'Review out of date', appearance: 'moved' },
  unreviewed: { text: 'Needs review', appearance: 'removed' },
};

/** Two lines in a cell: what it says, and a quieter detail under it. */
/** @param {{ children: any, detail?: string | null, isQuiet?: boolean, isUrgent?: boolean }} props */
const Cell = ({ children, detail, isQuiet = false, isUrgent = false }) => (
  <Stack space="space.025">
    <Line color={isQuiet ? 'color.text.subtle' : undefined}>{children}</Line>
    {detail ? <Line size="small" color={isUrgent ? 'color.text.danger' : 'color.text.subtle'}>{detail}</Line> : null}
  </Stack>
);

function RiskCell({ row }) {
  const style = riskStyle(row.label);
  const tag = row.waiting || row.review === 'reviewed' || row.review === 'stale' ? REVIEWS[row.review] : null;
  const { again } = row;
  const tone = again?.changed && riskRank(again.label) < riskRank(row.label) ? 'color.text.danger' : 'color.text.subtle';
  return (
    <Stack space="space.050">
      <Inline space="space.050" rowSpace="space.050" shouldWrap>
        <Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge>
        {/* Edited after the result was saved: the verdict may be out of date until someone saves it again. */}
        {row.edited ? <Lozenge appearance="moved">Edited since</Lozenge> : null}
        {tag ? <Lozenge appearance={tag.appearance}>{tag.text}</Lozenge> : null}
      </Inline>
      {/* Two spans, so that a narrow column breaks between them and not inside "High-risk". */}
      {again ? (
        <Inline space="space.050" shouldWrap>
          <Line size="small" color={tone}>Re-check of the new text:</Line>
          <Line size="small" color={tone}>{again.changed ? riskStyle(again.label).short : 'same verdict'}</Line>
        </Inline>
      ) : null}
    </Stack>
  );
}

// In DynamicTable a cell's key is its sort value: a string, compared with numbers in numeric order. React needs it to be
// unique in the row as well, so the dates carry the name of their column.
const pad = (n) => String(n).padStart(2, '0');
function cells(row) {
  const [role, gloss] = ROLES[row.role] ?? ['Not confirmed', null];
  const next = row.next ?? '9999-12-31';
  return [
    {
      key: row.name.toLowerCase(),
      content: (
        <Stack space="space.025">
          <Line maxLines={2}>{row.href ? <Link href={row.href}>{row.name}</Link> : row.name}</Line>
          <Inline space="space.050" alignBlock="center">
            <Icon glyph={row.kind === 'issue' ? 'task' : 'page'} size="small" label="" color="color.icon.subtle" />
            <Line size="small" color="color.text.subtle">
              {[row.kind === 'issue' ? 'Jira work item' : 'Confluence page', row.status].filter(Boolean).join(' · ')}
            </Line>
          </Inline>
        </Stack>
      ),
    },
    { key: `${pad(riskRank(row.label))} ${next} ${row.name.toLowerCase()}`, content: <RiskCell row={row} /> },
    { key: ROLES[row.role] ? row.role : 'zz', content: <Cell detail={gloss} isQuiet={!gloss}>{role}</Cell> },
    {
      key: `next ${next}`,
      content: row.next
        ? <Cell detail={row.passed ? 'Passed, check again' : daysAway(row.days)} isUrgent={row.passed}>{formatDate(row.next)}</Cell>
        : <Cell isQuiet>No later date</Cell>,
    },
    {
      key: `checked ${row.checkedOn ?? '0000-00-00'}`,
      content: <Cell detail={row.rulesAsOf ? `Rules as of ${formatDate(row.rulesAsOf)}` : null} isQuiet={!row.checkedOn}>{formatDate(row.checkedOn) ?? 'Unknown'}</Cell>,
    },
  ];
}

/**
 * The register's list: one row per checked AI system, Jira and Confluence together, most serious first. The name opens
 * the work item or page.
 * @param {{ rows: any[] }} props from `registerRows`
 */
export function RegisterTable({ rows }) {
  return (
    <DynamicTable head={HEAD} rows={rows.map((row) => ({ key: row.id, cells: cells(row) }))} rowsPerPage={10}
      defaultSortKey="risk" defaultSortOrder="ASC" label="AI systems" />
  );
}
