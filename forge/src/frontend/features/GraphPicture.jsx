// The picture of the graph: the work item and its linked items as nodes on one line, drawn with boxes. The line to the
// items that changed the outcome takes the colour of the verdict; the words on each node say the same without colour.
import React from 'react';
import { Box, Button, Icon, Inline, Link, Stack, Strong, Text, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { lawOf, meaningOf, quietLabel, shortName, tagOf, together, typeOf } from './graphStory.js';

const GREY = 'color.border';
const GLYPHS = { workItem: 'issue', comment: 'comment', goal: 'flag-filled', page: 'page', pullRequest: 'bitbucket-pullrequests', rest: 'more', more: 'more' };
/** Lines in one list of linked items. */
const MAX_NODES = 4;

const line = (side, color) => ({ [`border${side}Width`]: 'border.width.selected', [`border${side}Style`]: 'solid', [`border${side}Color`]: color });

/** The line from the row above down to an arm at this node (a label has none), and on to the next row when there is one. */
function Rail({ height, trunk, arm, below }) {
  return (
    <Stack>
      <Box xcss={xcss({ width: '20px', minWidth: '20px', height, ...line('Left', trunk), ...(arm ? line('Bottom', arm) : {}) })} />
      {below ? <Box xcss={xcss({ width: '20px', minWidth: '20px', flexGrow: 1, ...line('Left', below) })} /> : null}
    </Stack>
  );
}

const root = xcss({
  display: 'inline-block', paddingInline: 'space.150', paddingBlock: 'space.075', borderRadius: 'radius.large',
  borderWidth: 'border.width', borderStyle: 'solid', borderColor: 'color.border', backgroundColor: 'color.background.neutral',
});
const tree = xcss({ paddingLeft: 'space.200' });
const fill = xcss({ flexGrow: 1, width: '0px' });

/**
 * The rows under the work item: the linked items that changed the outcome, then the others under a label that says what
 * was found about them. Items tested as one group (`rest`) take the group's effect.
 */
function rowsOf({ items, rest, complete }) {
  const found = (effect) => [...items.filter((item) => item.effect === effect), ...(rest && rest.effect === effect ? rest.items : [])];
  const under = (label, nodes) => (nodes.length ? [{ id: label, label }, ...listed(nodes)] : []);
  const none = found(null);
  return [
    ...items.filter((item) => item.effect), ...(rest?.effect ? [{ id: 'rest', kind: 'rest', ...rest }] : []),
    ...under(quietLabel(complete, none.length), none), ...under('Not checked', found(undefined)),
  ];
}

/** A short list: the last nodes of a long one share one line. */
function listed(nodes) {
  if (nodes.length <= MAX_NODES) return nodes;
  const shown = nodes.slice(0, MAX_NODES - 1);
  return [...shown, { id: `${nodes[0].id} and more`, kind: 'more', title: `${nodes.length - shown.length} more linked items` }];
}

/**
 * @param {{ impact: any, colors: any, leftOut: string | null, onLeaveOut: (id: string | null) => any }} props
 *   `leftOut` is the id of the item the reader took out to see the verdict without it.
 */
export function GraphPicture({ impact, colors, leftOut, onLeaveOut }) {
  const rows = rowsOf(impact);
  /** The official text is quoted once for each provision, in the first row whose words lead to it. */
  const quotesIn = (row) => (provision) => rows.find(({ words }) => words?.some((word) => word.provision === provision)) === row;
  const lit = rows.map((row) => Boolean(row.effect) && row.id !== leftOut);
  const last = lit.lastIndexOf(true);
  return (
    <Stack testId="actpath-graph-picture">
      <Box><Box xcss={root}><Text weight="medium">{`This work item, ${impact.issueKey}`}</Text></Box></Box>
      <Box xcss={tree}>
        {rows.map((row, index) => (
          <Inline key={row.id} alignBlock="stretch">
            <Rail height={row.effect ? '32px' : '19px'} trunk={index <= last ? colors.border : GREY} arm={row.label ? null : lit[index] ? colors.border : GREY}
              below={index === rows.length - 1 ? null : index < last ? colors.border : GREY} />
            <Box xcss={fill}>
              {row.effect ? <Cause node={row} tag={tagOf(row, impact)} colors={colors} isQuoted={quotesIn(row)} isOut={row.id === leftOut} onLeaveOut={onLeaveOut} /> : null}
              {row.label ? <Box xcss={note}><Text size="small" color="color.text.subtle">{row.label}</Text></Box> : null}
              {row.kind && !row.effect ? <Box xcss={quiet}><Name node={row} />{row.words?.length ? <Box xcss={indent}><Words words={row.words} isQuoted={quotesIn(row)} /></Box> : null}</Box> : null}
            </Box>
          </Inline>
        ))}
      </Box>
    </Stack>
  );
}

const quiet = xcss({ paddingLeft: 'space.100', paddingTop: 'space.100' });
const note = xcss({ paddingLeft: 'space.100', paddingTop: 'space.150' });
// As high as a line of text, so the icon sits in the middle of the first line, also when the name takes two.
const firstLine = xcss({ height: '20px' });
const indent = xcss({ paddingLeft: 'space.250' });

/** A linked item that changed the outcome: what it says, the words the rules matched, and the law they led to. */
function Cause({ node, tag, colors, isQuoted, isOut, onLeaveOut }) {
  const card = xcss({
    marginTop: 'space.100', padding: 'space.150', borderRadius: 'radius.large', borderWidth: 'border.width',
    ...(isOut ? { borderStyle: 'dashed', borderColor: 'color.border.bold', backgroundColor: 'elevation.surface' }
      : { borderStyle: 'solid', borderColor: colors.border, backgroundColor: colors.soft }),
  });
  const label = xcss({ backgroundColor: isOut ? 'color.background.neutral' : colors.bold, borderRadius: 'radius.small', paddingInline: 'space.075', paddingBlock: 'space.025' });
  return (
    <Box xcss={card}>
      <Stack space="space.100">
        <Inline space="space.100" rowSpace="space.050" alignBlock="center" spread="space-between" shouldWrap>
          <Name node={node} color={isOut ? undefined : colors.text} />
          <Box xcss={label}><Text size="small" weight="semibold" color={isOut ? 'color.text' : colors.onBold}>{isOut ? 'Left out' : tag}</Text></Box>
        </Inline>
        {node.quote ? <BoxedText>{'“'}<Marked parts={node.quote} />{'”'}</BoxedText> : null}
        {node.words?.length ? <Words words={node.words} isQuoted={isQuoted} /> : null}
        {node.kind === 'rest' ? (
          <Stack space="space.050">
            <BoxedText size="small">Checked together, not one by one.</BoxedText>
            {listed(node.items).map((item) => <Name key={item.id} node={item} />)}
          </Stack>
        ) : null}
        {node.without ? (
          <Box>
            <Button spacing="compact" onClick={() => onLeaveOut(isOut ? null : node.id)}>{isOut ? `Put ${shortName(node)} back` : `Leave out ${shortName(node)}`}</Button>
          </Box>
        ) : null}
      </Stack>
    </Box>
  );
}

/** The matched phrases and what each one means: the provision, linked, with the start of the official text (`isQuoted`). */
function Words({ words, isQuoted }) {
  return (
    <Stack space="space.050">
      {words.map((word) => {
        const law = lawOf(word.provision);
        return (
          <BoxedText key={`${word.phrase} ${meaningOf(word)}`} size="small">
            {`“${word.phrase}” → `}
            {law ? <Link href={law.url} openNewTab>{meaningOf(word)}</Link> : meaningOf(word)}
            {law && isQuoted(word.provision) ? `: “${together(law.text)}”` : null}
          </BoxedText>
        );
      })}
    </Stack>
  );
}

/** @param {{ node: any, color?: any }} props */
function Name({ node, color = 'color.icon.subtle' }) {
  const title = node.marks ? <Marked parts={node.marks} /> : node.title;
  return (
    <Inline space="space.100">
      <Inline alignBlock="center"><Box xcss={firstLine} /><Icon glyph={GLYPHS[node.kind]} label="" size="small" color={color} /></Inline>
      <BoxedText>
        {node.kind === 'rest' ? `${node.items.length} other linked items` : null}
        {node.kind === 'more' ? node.title : null}
        {node.kind === 'workItem' ? <>{typeOf(node)} <Opens url={node.url}>{node.key}</Opens> {title}</> : null}
        {/* The words of a comment that changed the outcome are quoted right below, so its name is enough here. */}
        {node.kind === 'comment' ? node.effect ? <Opens url={node.url}>Comment</Opens> : <>Comment <Opens url={node.url}>{`“${node.title}”`}</Opens></> : null}
        {['goal', 'page', 'pullRequest'].includes(node.kind) ? <>{typeOf(node)} <Opens url={node.url}>{title}</Opens></> : null}
      </BoxedText>
    </Inline>
  );
}

function Opens({ url, children }) {
  return url ? <Link href={url} openNewTab>{children}</Link> : <>{children}</>;
}

/** Text with some words in bold. @param {{ parts: { text: string, match: boolean }[] }} props */
export function Marked({ parts }) {
  const last = parts.map(({ text }) => text.includes(' ')).lastIndexOf(true);
  return (
    <>
      {parts.map(({ text, match }, index) => {
        const words = index === last ? together(text) : text;
        return match ? <Strong key={index}>{words}</Strong> : words;
      })}
    </>
  );
}
