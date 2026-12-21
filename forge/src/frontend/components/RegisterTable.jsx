import React from 'react';
import { DynamicTable, Icon, Inline, Link, Lozenge, Stack, Text } from '@forge/react';
import { daysAway, formatDate, riskRank, riskStyle } from './model.js';

const HEAD = { cells: [
  { key: 'item', content: 'AI system', isSortable: true, width: 36 },
  { key: 'risk', content: 'Risk', isSortable: true, width: 23 },
  { key: 'role', content: 'Your role', isSortable: true, width: 16 },
  { key: 'next', content: 'Next duties start', isSortable: true, width: 13 },
  { key: 'checked', content: 'Last checked', isSortable: true, width: 12 },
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
    <Text color={isQuiet ? 'color.text.subtle' : undefined}>{children}</Text>
    {detail ? <Text size="small" color={isUrgent ? 'color.text.danger' : 'color.text.subtle'}>{detail}</Text> : null}
  </Stack>
);

function RiskCell({ row }) {
  const style = riskStyle(row.label);
  const tag = row.waiting || row.review === 'reviewed' || row.review === 'stale' ? REVIEWS[row.review] : null;
  return (
    <Inline space="space.050" rowSpace="space.050" shouldWrap>
      <Lozenge appearance={style.appearance} isBold>{style.short}</Lozenge>
      {/* Edited after the result was saved: the verdict may be out of date until someone saves it again. */}
      {row.edited ? <Lozenge appearance="moved">Edited since</Lozenge> : null}
      {tag ? <Lozenge appearance={tag.appearance}>{tag.text}</Lozenge> : null}
    </Inline>
  );
}

// In DynamicTable a cell's key is its sort value: a string, compared with numbers in numeric order.
const pad = (n) => String(n).padStart(2, '0');
function cells(row) {
  const [role, gloss] = ROLES[row.role] ?? ['Not confirmed', null];
  const next = row.next ?? '9999-12-31';
  return [
    {
      key: row.name.toLowerCase(),
      content: (
        <Stack space="space.025">
          <Text maxLines={2}>{row.href ? <Link href={row.href}>{row.name}</Link> : row.name}</Text>
          <Inline space="space.050" alignBlock="center">
            <Icon glyph={row.kind === 'issue' ? 'task' : 'page'} size="small" label="" color="color.icon.subtle" />
            <Text size="small" color="color.text.subtle">
              {[row.kind === 'issue' ? 'Jira work item' : 'Confluence page', row.status].filter(Boolean).join(' · ')}
            </Text>
          </Inline>
        </Stack>
      ),
    },
    { key: `${pad(riskRank(row.label))} ${next} ${row.name.toLowerCase()}`, content: <RiskCell row={row} /> },
    { key: ROLES[row.role] ? row.role : 'zz', content: <Cell detail={gloss} isQuiet={!gloss}>{role}</Cell> },
    {
      key: next,
      content: row.next
        ? <Cell detail={row.passed ? 'Passed, check again' : daysAway(row.days)} isUrgent={row.passed}>{formatDate(row.next)}</Cell>
        : <Cell isQuiet>None upcoming</Cell>,
    },
    {
      key: row.checkedOn ?? '0000-00-00',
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
