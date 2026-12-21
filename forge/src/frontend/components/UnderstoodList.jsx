import React, { useState } from 'react';
import { Button, Em, Inline, Link, List, ListItem, Lozenge, Stack, Text } from '@forge/react';
import { Section } from './Section.jsx';
import { annexUses, factSource, factText, plural, roleText } from './model.js';

/** @type {Record<string, {label: string, appearance: 'default' | 'success' | 'new'}>} */
const sources = {
  text: { label: 'from the text', appearance: 'default' },
  answer: { label: 'your answer', appearance: 'success' },
  graph: { label: 'from linked work', appearance: 'new' },
};

/** A quiet button that opens and closes something below it. UI Kit buttons take no aria-expanded, so the words say it. */
/** @param {{ open: boolean, onToggle: () => void, show: string, hide: string }} props */
function Toggle({ open, onToggle, show, hide }) {
  return (
    <Inline>
      <Button appearance="subtle" spacing="compact" iconBefore={open ? 'chevron-down' : 'chevron-right'} onClick={onToggle}>{open ? hide : show}</Button>
    </Inline>
  );
}

/**
 * What ActPath read from the text, each with the user's own words that led to it, so nothing looks like magic.
 * `folded` shows only a button until it is opened (under an open question); otherwise only the list of phrases is
 * folded. `quoted` lists the Annex III points whose official wording is already on the same screen.
 * @param {{ system: any, folded?: boolean, answers?: any, evidence?: any, quoted?: string[] }} props
 */
export function UnderstoodList({ system, folded = false, answers, evidence, quoted = [] }) {
  const [shown, setShown] = useState(!folded);
  const [open, setOpen] = useState(folded);
  const understood = system?.understood ?? [];
  const uses = annexUses(system);
  const fold = folded ? <Toggle open={shown} onToggle={() => setShown(!shown)} show="Show what ActPath read so far" hide="Hide what ActPath read so far" /> : null;
  if (!shown) return fold;
  return (
    <Stack space="space.100">
      {fold}
      <Section title="What ActPath read from this" testId="actpath-understood">
        <Text as="span"><Em>Role:</Em> {roleText(system?.role)}</Text>
        {uses.length ? (
          // Plain text, not tags: tags cut long Annex III names, and the name is the point.
          <Stack space="space.050">
            <Text as="span" weight="medium">High-impact uses (Annex III)</Text>
            <List type="unordered">
              {uses.map((u) => (
                <ListItem key={u.code}>
                  <Stack space="space.050">
                    <Text as="span">{u.detail ? `${u.label}: ${u.detail}` : u.label}</Text>
                    {u.quote && !quoted.includes(u.code) ? (
                      // The law's own words for the use, so the verdict can be checked against the source at a glance.
                      <Text as="span" size="small" color="color.text.subtle">
                        <Em>{`“${u.quote.text}”`}</Em>{' '}<Link href={u.quote.url} openNewTab>{`Annex III ${u.code} on EUR-Lex`}</Link>
                      </Text>
                    ) : null}
                  </Stack>
                </ListItem>
              ))}
            </List>
          </Stack>
        ) : <Text as="span" color="color.text.subtle">No Annex III use confirmed.</Text>}
        {understood.length && !folded ? (
          <Toggle open={open} onToggle={() => setOpen(!open)} show={`Show the ${plural(understood.length, 'phrase')} ActPath used`} hide="Hide the phrases ActPath used" />
        ) : null}
        {understood.length && open ? (
          <List type="unordered">
            {understood.map((item) => {
              const tag = sources[factSource(item, { ...evidence, answers }) ?? ''];
              return (
                <ListItem key={`${item.fact}-${item.phrase}`}>
                  <Inline space="space.050" alignBlock="center" shouldWrap>
                    <Text as="span">{`${factText(item.fact)} `}<Em>{`(from “${item.phrase}”)`}</Em></Text>
                    {tag ? <Lozenge appearance={tag.appearance}>{tag.label}</Lozenge> : null}
                  </Inline>
                </ListItem>
              );
            })}
          </List>
        ) : null}
      </Section>
    </Stack>
  );
}
