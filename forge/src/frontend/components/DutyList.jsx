import React, { useState } from 'react';
import { Box, Button, Heading, Icon, Inline, Link, Lozenge, Pressable, Stack, Text, xcss } from '@forge/react';
import { Section } from './Section.jsx';
import { daysLeft, eurlexUrlFor, groupDuties, plural } from './model.js';
import { dutyCrosswalk } from '../../legal/crosswalk.js';

const card = {
  borderWidth: 'border.width',
  borderStyle: /** @type {const} */ ('solid'),
  borderColor: 'color.border',
  borderRadius: 'radius.large',
  overflow: /** @type {const} */ ('hidden'),
};
const upcoming = xcss(card);
const inForce = xcss({ ...card, borderColor: 'color.border.warning' });
const headUpcoming = xcss({ backgroundColor: 'elevation.surface.sunken', paddingInline: 'space.150', paddingBlock: 'space.100' });
const headInForce = xcss({ backgroundColor: 'color.background.warning', paddingInline: 'space.150', paddingBlock: 'space.100' });
const row = xcss({ borderTopWidth: 'border.width', borderTopStyle: 'solid', borderTopColor: 'color.border', paddingInline: 'space.050', paddingBlock: 'space.050' });
const opener = xcss({ width: '100%', padding: 'space.050', borderRadius: 'radius.small', backgroundColor: 'color.background.neutral.subtle', ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' } });
const wide = xcss({ width: '100%' });
const article = xcss({ minWidth: '96px', textAlign: 'end', paddingBlock: 'space.075', paddingInlineEnd: 'space.100' });
const details = xcss({ paddingInlineStart: 'space.300', paddingInlineEnd: 'space.100', paddingBlockEnd: 'space.100' });
const more = xcss({ borderTopWidth: 'border.width', borderTopStyle: 'solid', borderTopColor: 'color.border', paddingInline: 'space.200', paddingBlock: 'space.050' });

// A group longer than this shows its first duties and a button for the rest.
const FIRST = 5;
const LONG = 7;

/** One duty on one line: what to do and the exact article on EUR-Lex. Opening it shows the plain-language details. */
/** @param {{ duty: any, isOpen?: boolean }} props */
export function DutyItem({ duty, isOpen = false }) {
  const [open, setOpen] = useState(isOpen);
  const related = dutyCrosswalk(duty.id);
  // "Article 53(1); Article 111(3)" is two places in the law, so two links.
  const articles = String(duty.article ?? '').split(/;\s*/).filter(Boolean)
    .map((name, index) => ({ name, url: (index ? eurlexUrlFor(name) : null) ?? duty.eurlex_url }));
  return (
    <Box role="listitem" xcss={row} testId="actpath-duty">
      <Inline space="space.050" alignBlock="start">
        <Box xcss={wide}>
          <Pressable xcss={opener} onClick={() => setOpen(!open)}>
            <Inline space="space.100" alignBlock="start">
              {/* In a box, so that it stays on the first line of a title that wraps. */}
              <Box><Icon glyph={open ? 'chevron-down' : 'chevron-right'} size="small" label={open ? 'Hide details:' : 'Show details:'} color="color.icon.subtle" /></Box>
              <Text as="span" weight="medium">{duty.title}</Text>
            </Inline>
          </Pressable>
        </Box>
        <Box xcss={article}>
          {/* 24 px from one link to the next, so that each is easy to hit. */}
          <Stack space="space.100" alignInline="end">
            {articles.map(({ name, url }) => (
              <Text key={name} as="span" size="small" color="color.text.subtle">{url ? <Link href={url} openNewTab>{name}</Link> : name}</Text>
            ))}
          </Stack>
        </Box>
      </Inline>
      {open ? (
        <Box xcss={details}>
          <Stack space="space.050">
            {duty.summary ? <Text as="span" size="small">{duty.summary}</Text> : null}
            {related.length ? (
              <Text as="span" size="small" color="color.text.subtle">
                {'Related references to review: '}
                {related.map((tag, index) => <React.Fragment key={tag.label}>{index ? ', ' : ''}<Link href={tag.source} openNewTab>{tag.label}</Link></React.Fragment>)}
              </Text>
            ) : null}
            {duty.verified ? null : <Inline><Lozenge appearance="default">Not re-checked</Lozenge></Inline>}
          </Stack>
        </Box>
      ) : null}
    </Box>
  );
}

/** @param {{ group: any, days?: number | null, calm?: boolean }} props */
function DutyGroup({ group, days, calm }) {
  const [all, setAll] = useState(false);
  const now = group.status === 'in_force';
  const shown = all || group.duties.length <= LONG ? group.duties : group.duties.slice(0, FIRST);
  const left = daysLeft(days);
  const urgent = now && !calm;
  return (
    <Box xcss={urgent ? inForce : upcoming}>
      <Box xcss={urgent ? headInForce : headUpcoming}>
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Heading as="h4" size="xsmall">{group.heading}</Heading>
            {left ? <Text as="span" size="small" color="color.text.subtle">{left}</Text> : null}
          </Inline>
          <Text as="span" size="small" color="color.text.subtle">{plural(group.duties.length, 'duty', 'duties')}</Text>
        </Inline>
      </Box>
      <Box role="list">
        {/* What applies today is explained right away; the rest opens one by one. */}
        {shown.map((duty) => <DutyItem key={duty.id} duty={duty} isOpen={now && group.duties.length <= 2} />)}
      </Box>
      {shown.length < group.duties.length ? (
        <Box xcss={more}>
          <Button appearance="subtle" spacing="compact" onClick={() => setAll(true)}>{`Show all ${group.duties.length}`}</Button>
        </Box>
      ) : null}
    </Box>
  );
}

/**
 * Duties grouped by the date they apply: in force now, then each upcoming date. `hint` replaces the line under the
 * title, `rest` says where the duties are that the API left out of a long list, `empty` is the text without any duty,
 * and `calm` takes the warning colour off the duties in force (for a verdict that is good news).
 * @param {{ duties: any[], dutyCount?: number, webAppUrl?: string, role?: string, nextDeadline?: any, hint?: string, rest?: string, empty?: string, calm?: boolean }} props
 */
export function DutyList({ duties, dutyCount, webAppUrl, role, nextDeadline, hint, rest, empty, calm }) {
  const groups = groupDuties(duties);
  if (!groups.length) {
    return <Text>{empty ?? 'No specific duties were found for this role and use. General duties, such as AI literacy, may still apply.'}</Text>;
  }
  const hidden = Math.max(0, (dutyCount ?? 0) - (duties?.length ?? 0));
  return (
    <Section
      title={`${role === 'provider' ? 'Provider duties' : role === 'deployer' ? 'Deployer duties' : 'What you must do'} (${dutyCount ?? duties.length})`}
      hint={hint ?? 'Open a duty for its details. The articles open on EUR-Lex.'}
    >
      {groups.map((group) => <DutyGroup key={group.id} group={group} calm={calm} days={group.date && group.date === nextDeadline?.date ? nextDeadline.days : null} />)}
      {hidden > 0 ? (
        <Text as="span" size="small" color="color.text.subtle">
          {`${plural(hidden, 'more duty', 'more duties')} not listed here. ${rest ?? ''} `.trimEnd()}
          {webAppUrl ? <>{' '}<Link href={webAppUrl} openNewTab>See the full list in ActPath</Link></> : null}
        </Text>
      ) : null}
    </Section>
  );
}
