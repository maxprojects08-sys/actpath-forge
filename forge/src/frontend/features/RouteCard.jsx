// The card of one station of "Route through the AI Act": the words of the text on the left, the words of the law on the
// right, and one plain sentence that joins them.
import React from 'react';
import { Box, Heading, Inline, Link, Lozenge, Stack, Strong, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';

const card = (borderColor) => xcss({
  borderWidth: 'border.width', borderStyle: 'solid', borderColor, borderRadius: 'radius.large', padding: 'space.200', backgroundColor: 'elevation.surface',
});
const side = xcss({ flexGrow: 1, width: '45%', minWidth: '200px' });

const Quote = ({ parts }) => parts.map((part, index) => (part.strong ? <Strong key={index}>{part.text}</Strong> : part.text));

/** Who says the quoted words: the heading above them, and the pair of "The law says" beside it. */
function placeText(word, thing) {
  if (thing === 'version') return 'This version says';
  if (word.place === 'graph') return 'Linked work says';
  return word.place === 'text' ? `This ${thing} says` : `This ${thing} or its linked work says`;
}

/** The exact words of the law, with the provision linked on EUR-Lex. */
function Law({ law }) {
  return (
    <Stack space="space.050">
      <BoxedText size="small" color="color.text.subtle">The law says: <Link href={law.url} openNewTab>{law.label}</Link></BoxedText>
      <BoxedText>“<Quote parts={law.parts} />”</BoxedText>
    </Stack>
  );
}

/** What the user answered at this station. */
function Answers({ answers }) {
  return (
    <Stack space="space.050">
      <BoxedText size="small" color="color.text.subtle">{answers.length > 1 ? 'Your answers' : 'Your answer'}</BoxedText>
      {answers.map((answer) => <BoxedText key={answer} size={answers.length > 1 ? 'medium' : 'large'}>{answer}</BoxedText>)}
    </Stack>
  );
}

/** What stands on the left: the quoted words and what the user answered. */
function Words({ match, answers, thing }) {
  if (!match.words.length && answers.length) return <Answers answers={answers} />;
  if (!match.words.length) {
    return (
      <Stack space="space.050">
        <BoxedText size="small" color="color.text.subtle">{match.example ? 'No single phrase. By its meaning, the text is closest to this example:' : 'No single phrase to quote. ActPath read it from the text as a whole.'}</BoxedText>
        {match.example ? <BoxedText size="large">{match.example}</BoxedText> : null}
      </Stack>
    );
  }
  const [{ linked }] = match.words;
  return (
    <Stack space="space.150">
      <Stack space="space.050">
        <Inline space="space.075" rowSpace="space.050" alignBlock="center" shouldWrap>
          <BoxedText size="small" color="color.text.subtle">{placeText(match.words[0], thing)}</BoxedText>
          {linked ? <Lozenge appearance="new" maxWidth="100%">{linked}</Lozenge> : null}
        </Inline>
        {match.said.map((parts, index) => <BoxedText key={index} size="large">“<Quote parts={parts} />”</BoxedText>)}
      </Stack>
      {answers.length ? <Answers answers={answers} /> : null}
    </Stack>
  );
}

/** A further provision at the same station, on one line: its words, where they lead, and the deciding phrase of the law. */
function Also({ match }) {
  const words = match.words[0];
  return (
    <BoxedText>
      Also: {words ? <>“<Quote parts={words.parts} />” → </> : null}<Link href={match.law.url} openNewTab>{match.provision}</Link>{match.law.key ? `, “… ${match.law.key} …”` : ''}
    </BoxedText>
  );
}

/** What was looked for at a passed station, in two columns that become one on a narrow screen. */
function Looked({ title, items }) {
  const half = Math.ceil(items.length / 2);
  return (
    <Stack space="space.050">
      <BoxedText size="small" color="color.text.subtle">{title}</BoxedText>
      <Inline space="space.200" rowSpace="space.025" shouldWrap>
        {[items.slice(0, half), items.slice(half)].map((column) => (
          <Box key={column[0]} xcss={side}><Stack space="space.025">{column.map((item) => <BoxedText key={item} size="small">{item}</BoxedText>)}</Stack></Box>
        ))}
      </Inline>
    </Stack>
  );
}

/** @param {{ station: any, color: string, thing: 'work item' | 'page' | 'version' }} props */
export function RouteCard({ station, color, thing }) {
  const { asks, says, quote, looked, facts = [], list = [], more = 0, answers = [] } = station;
  const [first, ...others] = station.matches;
  return (
    <Box xcss={card(color)} testId="actpath-route-card">
      <Stack space="space.200">
        <Stack space="space.050">
          <Heading as="h4" size="xsmall">{asks}</Heading>
          <BoxedText>{says}</BoxedText>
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
                <BoxedText size="small" color="color.text.subtle">What ActPath read</BoxedText>
                {facts.map((item) => <BoxedText key={item.fact}><Strong>{`“${item.phrase}”`}</Strong>{` → ${item.fact}`}</BoxedText>)}
              </Stack>
            </Box>
            <Box xcss={side}><Law law={quote} /></Box>
          </Inline>
        ) : quote ? (
          <Stack space="space.150">
            <Law law={quote} />
            {looked ? <Looked {...looked} /> : null}
          </Stack>
        ) : null}
        {list.length ? (
          <Stack space="space.050">
            {list.map((duty) => <BoxedText key={duty.title}>{duty.title} <Link href={duty.url} openNewTab>{duty.article}</Link></BoxedText>)}
            {more ? <BoxedText size="small" color="color.text.subtle">{`and ${more} more in the list below`}</BoxedText> : null}
          </Stack>
        ) : null}
      </Stack>
    </Box>
  );
}
