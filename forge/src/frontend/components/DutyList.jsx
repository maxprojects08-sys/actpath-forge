import React from 'react';
import { Box, Heading, Inline, Link, List, ListItem, Lozenge, Stack, Strong, Text, xcss } from '@forge/react';
import { groupDuties, plural } from './model.js';
import { dutyCrosswalk } from '../../legal/crosswalk.js';

const groupStyle = xcss({
  borderLeftWidth: 'border.width.selected',
  borderLeftStyle: 'solid',
  borderLeftColor: 'color.border',
  paddingLeft: 'space.150',
});

const inForceStyle = xcss({
  borderLeftWidth: 'border.width.selected',
  borderLeftStyle: 'solid',
  borderLeftColor: 'color.border.warning',
  paddingLeft: 'space.150',
});

/** One duty: what to do, in plain words, then the exact article as a EUR-Lex link that opens in a new tab. */
export function DutyItem({ duty }) {
  return (
    <ListItem>
      <Stack space="space.025">
        <Text><Strong>{duty.title}</Strong></Text>
        {duty.summary ? <Text>{duty.summary}</Text> : null}
        {duty.financial_sector_note ? (
          <Stack space="space.025">
            <Text size="small"><Strong>Financial-sector rules: </Strong>{duty.financial_sector_note.summary}{' '}
              <Link href={duty.financial_sector_note.eurlex_url} openNewTab>{duty.financial_sector_note.article}</Link>
            </Text>
            <Text size="small" color="color.text.subtle">{duty.financial_sector_note.quote}</Text>
          </Stack>
        ) : null}
        <Inline space="space.075" alignBlock="center" shouldWrap>
          {duty.eurlex_url
            ? <Link href={duty.eurlex_url} openNewTab>{`${duty.article} (EUR-Lex)`}</Link>
            : <Text color="color.text.subtle">{duty.article}</Text>}
          {duty.verified ? null : <Lozenge appearance="default">Not re-checked</Lozenge>}
        </Inline>
        {dutyCrosswalk(duty.id).length ? (
          <Inline space="space.075" alignBlock="center" shouldWrap>
            <Text size="small">Related references to review</Text>
            {dutyCrosswalk(duty.id).map((tag) => (
              <Link key={tag.label} href={tag.source} openNewTab><Lozenge appearance="default">{tag.label}</Lozenge></Link>
            ))}
          </Inline>
        ) : null}
      </Stack>
    </ListItem>
  );
}

/** Duties grouped by the date they apply: in force now, then each upcoming date. */
/** @param {{ duties: any[], dutyCount?: number, webAppUrl?: string, role?: string }} props */
export function DutyList({ duties, dutyCount, webAppUrl, role }) {
  const groups = groupDuties(duties);
  if (!groups.length) {
    return <Text>No specific duties were found for this role and use. General duties, such as AI literacy, may still apply.</Text>;
  }
  const hidden = Math.max(0, (dutyCount ?? 0) - (duties?.length ?? 0));
  return (
    <Stack space="space.200">
      <Heading as="h3" size="xsmall">{`${role === 'provider' ? 'Provider duties' : role === 'deployer' ? 'Deployer duties' : 'What you must do'} (${plural(dutyCount ?? duties.length, 'duty', 'duties')})`}</Heading>
      {groups.map((group) => (
        <Box key={group.id} xcss={group.status === 'in_force' ? inForceStyle : groupStyle}>
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center">
              <Heading as="h4" size="xxsmall">{group.heading}</Heading>
              <Lozenge appearance={group.status === 'in_force' ? 'moved' : 'default'}>{plural(group.duties.length, 'duty', 'duties')}</Lozenge>
            </Inline>
            <List type="unordered">
              {group.duties.map((duty) => <DutyItem key={duty.id} duty={duty} />)}
            </List>
          </Stack>
        </Box>
      ))}
      {hidden > 0 ? (
        <Text>
          {`${plural(hidden, 'more duty', 'more duties')} not shown here. `}
          {webAppUrl ? <Link href={webAppUrl} openNewTab>See the full list in ActPath</Link> : null}
        </Text>
      ) : null}
    </Stack>
  );
}
