// The card of one station of "Route through the AI Act": the words of the text on the left, the words of the law on the
// right, and one plain sentence that joins them.
import React from 'react';
import { Box, Heading, Inline, Link, Lozenge, Stack, Strong, Text, xcss } from '@forge/react';
import { HIGH_RISK_AREAS } from './route.js';
import { BANNED_WORDS } from './routeLaw.js';

const card = (borderColor) => xcss({
  borderWidth: 'border.width', borderStyle: 'solid', borderColor, borderRadius: 'radius.large', padding: 'space.200', backgroundColor: 'elevation.surface',
});
const side = xcss({ flexGrow: 1, width: '45%', minWidth: '200px' });

const Quote = ({ parts }) => parts.map((part, index) => (part.strong ? <Strong key={index}>{part.text}</Strong> : part.text));

/** Where the quoted words stand, said in the heading above them. */
function placeText(word, thing) {
  if (thing === 'version') return 'Words in this version';
  if (word.place === 'graph') return 'Words in linked work';
  if (word.place === 'text') return thing === 'page' ? 'Words on this page' : 'Words in this work item';
  return `Words in this ${thing} or its linked work`;
}

/** The exact words of the law, with the provision linked on EUR-Lex. */
function Law({ law, children = null }) {
  return (
    <Stack space="space.050">
      <Text size="small" color="color.text.subtle">Words of the law: <Link href={law.url} openNewTab>{law.label}</Link></Text>
      <Text>“<Quote parts={law.parts} />{children}”</Text>
    </Stack>
  );
}

/** What stands on the left: the quoted words, else what the user answered. */
function Words({ match, answers, thing }) {
  if (match.words.length) {
    return (
      <Stack space="space.050">
        <Inline space="space.075" alignBlock="center" shouldWrap>
          <Text size="small" color="color.text.subtle">{placeText(match.words[0], thing)}</Text>
          {match.words[0].place === 'graph' ? <Lozenge appearance="new">{`Teamwork Graph${match.words[0].linked ? `: ${match.words[0].linked}` : ''}`}</Lozenge> : null}
        </Inline>
        {match.words.map((word, index) => <Text key={index} size="large">“<Quote parts={word.parts} />”</Text>)}
      </Stack>
    );
  }
  if (!answers.length) return <Text color="color.text.subtle">ActPath has no single phrase to quote here.</Text>;
  return (
    <Stack space="space.050">
      <Text size="small" color="color.text.subtle">{answers.length > 1 ? 'Your answers' : 'Your answer'}</Text>
      {answers.map((answer) => <Text key={answer} size="large">{answer}</Text>)}
    </Stack>
  );
}

/** A further provision at the same station, on one line: its words, where they lead, and the deciding phrase of the law. */
function Also({ match }) {
  const words = match.words[0];
  return (
    <Text>
      Also: {words ? <>“<Quote parts={words.parts} />” → </> : null}<Link href={match.law.url} openNewTab>{match.provision}</Link>{match.law.key ? `, “… ${match.law.key} …”` : ''}
    </Text>
  );
}

/** @param {{ station: any, color: string, thing: 'work item' | 'page' | 'version' }} props */
export function RouteCard({ station, color, thing }) {
  const { asks, says, quote, facts = [], list = [], more = 0, answers = [] } = station;
  const [first, ...others] = station.matches;
  return (
    <Box xcss={card(color)} testId="actpath-route-card">
      <Stack space="space.200">
        <Stack space="space.050">
          <Heading as="h4" size="xsmall">{asks}</Heading>
          <Text>{says}</Text>
        </Stack>
        {first ? (
          <Inline space="space.200" rowSpace="space.150" shouldWrap>
            <Box xcss={side}><Words match={first} answers={answers} thing={thing} /></Box>
            {first.law ? <Box xcss={side}><Law law={first.law} /></Box> : null}
          </Inline>
        ) : null}
        {others.filter((match) => match.law).map((match) => <Also key={match.provision} match={match} />)}
        {facts.length && quote ? (
          <Inline space="space.200" rowSpace="space.150" shouldWrap>
            <Box xcss={side}>
              <Stack space="space.050">
                <Text size="small" color="color.text.subtle">What ActPath read</Text>
                {facts.map((item) => <Text key={item.fact}><Strong>{`“${item.phrase}”`}</Strong>{` → ${item.fact}`}</Text>)}
              </Stack>
            </Box>
            <Box xcss={side}><Law law={quote} /></Box>
          </Inline>
        ) : quote ? (
          <Stack space="space.050">
            <Law law={quote}>{station.id === 'banned' ? BANNED_WORDS.map(({ point, words }) => ` (${point}) … ${words} …`).join('') : null}</Law>
            {station.id === 'use' ? <Text size="small" color="color.text.subtle">{`The list covers: ${HIGH_RISK_AREAS.join('; ')}.`}</Text> : null}
          </Stack>
        ) : null}
        {list.length ? (
          <Stack space="space.050">
            {list.map((duty) => <Text key={duty.title}>{duty.title} <Link href={duty.url} openNewTab>{duty.article}</Link></Text>)}
            {more ? <Text size="small" color="color.text.subtle">{`and ${more} more in the list below`}</Text> : null}
          </Stack>
        ) : null}
      </Stack>
    </Box>
  );
}
