import React from 'react';
import { Inline, Link, Text } from '@forge/react';
import { Section } from './Section.jsx';
import { citationGroups } from './model.js';

/**
 * Every legal source behind the verdict and the duties, one link per article or annex, so the list stays short.
 * @param {{ result: any }} props
 */
export function Citations({ result }) {
  const { linked, other } = citationGroups(result);
  if (!linked.length && !other.length) return null;
  return (
    <Section title="Legal sources" hint="Links open the official consolidated text of Regulation (EU) 2024/1689 on EUR-Lex.">
      {linked.length ? (
        <Inline space="space.200" rowSpace="space.100" shouldWrap>
          {linked.map((item) => <Link key={item.label} href={item.url} openNewTab>{item.text}</Link>)}
        </Inline>
      ) : null}
      {other.length ? <Text as="span" size="small" color="color.text.subtle">{`Also cited: ${other.join('; ')}`}</Text> : null}
    </Section>
  );
}
