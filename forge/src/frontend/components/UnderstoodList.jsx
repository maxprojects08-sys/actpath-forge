import React, { useState } from 'react';
import { Button, Heading, Inline, Link, List, ListItem, Lozenge, Stack, Text, Em } from '@forge/react';
import { annexUses, factSource, roleText } from './model.js';

/** @type {Record<string, {label: string, appearance: 'default' | 'success' | 'new'}>} */
const sources = {
  text: { label: 'from the text', appearance: 'default' },
  answer: { label: 'your answer', appearance: 'success' },
  graph: { label: 'from linked work', appearance: 'new' },
};

/** What ActPath read from the text, each with the user's own words that led to it, so nothing looks like magic. */
/** @param {{ system: any, collapsible?: boolean, answers?: any, evidence?: any }} props */
export function UnderstoodList({ system, collapsible = false, answers, evidence }) {
  const [open, setOpen] = useState(!collapsible);
  const understood = system?.understood ?? [];
  const uses = annexUses(system);
  return (
    <Stack space="space.100">
      <Heading as="h3" size="xsmall">What ActPath read from this</Heading>
      <Inline space="space.100" shouldWrap alignBlock="center">
        <Text><Em>Role:</Em> {roleText(system?.role)}</Text>
      </Inline>
      {uses.length ? (
        // Plain text, not tags: tags cut long Annex III names, and the name is the point.
        <Stack space="space.050">
          <Text weight="medium">High-impact uses (Annex III)</Text>
          <List type="unordered">
            {uses.map((u) => (
              <ListItem key={u.code}>
                <Stack space="space.050">
                  <Text>{u.detail ? `${u.label}: ${u.detail}` : u.label}</Text>
                  {u.quote ? (
                    // The law's own words for the use, so the verdict can be checked against the source at a glance.
                    <Text size="small" color="color.text.subtle">
                      <Em>{`“${u.quote.text}”`}</Em>{' '}<Link href={u.quote.url} openNewTab>{`Annex III ${u.code} on EUR-Lex`}</Link>
                    </Text>
                  ) : null}
                </Stack>
              </ListItem>
            ))}
          </List>
        </Stack>
      ) : <Text color="color.text.subtle">No Annex III use confirmed.</Text>}
      {understood.length && collapsible ? (
        <Inline>
          <Button appearance="subtle" spacing="compact" iconBefore={open ? 'chevron-down' : 'chevron-right'} onClick={() => setOpen(!open)}>
            {open ? `Hide the ${understood.length === 1 ? 'phrase' : 'phrases'} ActPath used` : understood.length === 1 ? 'Show the phrase ActPath used' : `Show the ${understood.length} phrases ActPath used`}
          </Button>
        </Inline>
      ) : null}
      {understood.length && open ? (
        <List type="unordered">
          {understood.map((item) => {
            const tag = sources[factSource(item, { ...evidence, answers }) ?? ''];
            return (
              <ListItem key={`${item.fact}-${item.phrase}`}>
                <Inline space="space.050" alignBlock="center" shouldWrap>
                  <Text>{`${item.fact} `}<Em>{`(from “${item.phrase}”)`}</Em></Text>
                  {tag ? <Lozenge appearance={tag.appearance}>{tag.label}</Lozenge> : null}
                </Inline>
              </ListItem>
            );
          })}
        </List>
      ) : null}
    </Stack>
  );
}
