// The card of one station of "Route through the AI Act": the words of the text on the left, the words of the law on the
// right, and one plain sentence that joins them.
import React from 'react';
import { Box, Heading, Inline, Link, Stack, Strong, Text, xcss } from '@forge/react';
import { BANNED_WORDS } from './routeLaw.js';
import { HIGH_RISK_AREAS } from './route.js';

const card = (borderColor) => xcss({
  borderWidth: 'border.width', borderStyle: 'solid', borderColor, borderRadius: 'radius.large', padding: 'space.200', backgroundColor: 'elevation.surface',
});
const side = xcss({ flexGrow: 1, width: '45%', minWidth: '200px' });

const Quote = ({ parts }) => parts.map((part, index) => (part.strong ? <Strong key={index}>{part.text}</Strong> : part.text));

/** Where the quoted words stand, said in the heading above them. */
function placeText(word, thing) {
  if (thing === 'version') return 'Words in this version';
  if (word.place === 'graph') return `Words in linked work${word.linked ? ` (${word.linked})` : ''}`;
  if (word.place === 'text') return thing === 'page' ? 'Words on this page' : 'Words in this work item';
  return `Words in this ${thing} or its linked work`;
}

/** @param {{ station: any, route: any, thing: 'work item' | 'page' | 'version' }} props */
export function RouteCard({ station, route, thing }) {
  const colors = route.line?.colors;
  const matches = station.matches;
  return (
    <Box xcss={card(colors?.bold ?? 'color.border')} testId="actpath-route-card">
      <Stack space="space.150">
        <Stack space="space.050">
          <Heading as="h4" size="xsmall">{station.name}</Heading>
          <Text>{station.says}</Text>
        </Stack>
        {matches.map((match, index) => (
          <Inline key={match.provision} space="space.200" rowSpace="space.100" shouldWrap>
            <Box xcss={side}>
              <Stack space="space.050">
                {match.words.map((word, at) => (
                  <Stack key={at} space="space.025">
                    {at === 0 ? <Text size="small" color="color.text.subtle">{placeText(word, thing)}</Text> : null}
                    <Text size="large">“<Quote parts={word.parts} />”</Text>
                  </Stack>
                ))}
                {index === 0 && !match.words.length && station.answers?.length ? (
                  <Stack space="space.025">
                    <Text size="small" color="color.text.subtle">Your answer</Text>
                    {station.answers.map((answer) => <Text key={answer}>{answer}</Text>)}
                  </Stack>
                ) : null}
              </Stack>
            </Box>
            {match.law ? (
              <Box xcss={side}>
                <Stack space="space.025">
                  <Text size="small" color="color.text.subtle">Words of the law: <Link href={match.law.url} openNewTab>{match.law.label}</Link></Text>
                  <Text>“<Quote parts={match.law.parts} />”</Text>
                </Stack>
              </Box>
            ) : null}
          </Inline>
        ))}
        {station.quote ? (
          <Stack space="space.025">
            <Text size="small" color="color.text.subtle">Words of the law: <Link href={station.quote.url} openNewTab>{station.quote.label}</Link></Text>
            <Text>“<Quote parts={station.quote.parts} />{station.id === 'banned' ? BANNED_WORDS.map(({ point, words }) => ` (${point}) … ${words} …`).join('') : null}”</Text>
            {station.id === 'use' ? <Text size="small" color="color.text.subtle">{`Annex III covers: ${HIGH_RISK_AREAS.join('; ')}.`}</Text> : null}
          </Stack>
        ) : null}
        {station.list?.length ? (
          <Stack space="space.050">
            {station.list.map((duty) => (
              <Text key={duty.title}>{duty.title} <Link href={duty.url} openNewTab>{duty.article}</Link></Text>
            ))}
            {station.more ? <Text size="small" color="color.text.subtle">{`and ${station.more} more, listed below`}</Text> : null}
          </Stack>
        ) : null}
      </Stack>
    </Box>
  );
}
