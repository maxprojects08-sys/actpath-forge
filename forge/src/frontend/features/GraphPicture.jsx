// The picture of the graph: the work item and its linked items as nodes on one line, drawn with boxes. The line to the
// items that changed the outcome takes the colour of the verdict; the words on each node say the same without colour.
import React from 'react';
import { Box, Icon, Inline, Link, Stack, Strong, Text, xcss } from '@forge/react';
import { meaningOf, tagOf, typeOf } from './graphStory.js';

const GREY = 'color.border';
const GLYPHS = { workItem: 'issue', comment: 'comment', goal: 'flag-filled', page: 'page', pullRequest: 'bitbucket-pullrequests', rest: 'more' };

const line = (side, color) => ({ [`border${side}Width`]: 'border.width.selected', [`border${side}Style`]: 'solid', [`border${side}Color`]: color });

/** The line down from the node above, with a short arm to this node; `below` is the colour of the line going on, if it does. */
function Rail({ color, below }) {
  return (
    <Stack>
      <Box xcss={xcss({ width: '20px', minWidth: '20px', height: '26px', ...line('Left', color), ...line('Bottom', color) })} />
      {below ? <Box xcss={xcss({ width: '20px', minWidth: '20px', flexGrow: 1, ...line('Left', below) })} /> : null}
    </Stack>
  );
}

const dot = xcss({ width: '10px', height: '10px', borderRadius: 'radius.full', backgroundColor: 'color.background.neutral.bold' });
const wide = xcss({ flexGrow: 1, width: '0px' });

/** @param {{ issueKey: string, items: any[], rest?: any, colors: any }} props */
export function GraphPicture({ issueKey, items, rest, colors }) {
  const nodes = [...items, ...(rest ? [{ id: 'rest', kind: 'rest', ...rest }] : [])];
  const lit = nodes.map((node) => Boolean(node.effect));
  const last = lit.lastIndexOf(true);
  return (
    <Stack testId="actpath-graph-picture">
      <Inline space="space.100" alignBlock="center">
        <Box xcss={dot} />
        <Text weight="medium">{`${issueKey}, this work item`}</Text>
      </Inline>
      <Box xcss={xcss({ paddingLeft: 'space.050' })}>
        {nodes.map((node, index) => (
          <Inline key={node.id} alignBlock="stretch">
            <Rail color={index <= last ? colors.border : GREY} below={index === nodes.length - 1 ? null : index < last ? colors.border : GREY} />
            <Box xcss={wide}>
              <Node node={node} colors={colors} isCause={lit[index]} />
            </Box>
          </Inline>
        ))}
      </Box>
    </Stack>
  );
}

function Node({ node, colors, isCause }) {
  const name = node.kind === 'rest' ? `${node.count} more linked items, checked together` : null;
  const card = xcss({
    marginTop: 'space.100', paddingInline: 'space.150', paddingBlock: 'space.100', borderRadius: 'radius.large',
    borderWidth: 'border.width', borderStyle: 'solid', borderColor: isCause ? colors.border : 'color.border',
    backgroundColor: isCause ? colors.soft : 'elevation.surface',
  });
  return (
    <Box xcss={card}>
      <Stack space="space.075">
        <Inline space="space.100" rowSpace="space.050" alignBlock="center" spread="space-between" shouldWrap>
          <Inline space="space.075" alignBlock="center">
            <Icon glyph={GLYPHS[node.kind]} label="" size="small" color={isCause ? colors.text : 'color.icon.subtle'} />
            <Text>{name ?? <Name node={node} />}</Text>
          </Inline>
          <Tag node={node} colors={colors} isCause={isCause} />
        </Inline>
        {node.quote ? <Text>{'“'}<Marked parts={node.quote} />{'”'}</Text> : null}
        {node.words?.length ? (
          <Text size="small">{node.words.map((word) => `“${word.phrase}”: ${meaningOf(word)}`).join(' · ')}</Text>
        ) : null}
      </Stack>
    </Box>
  );
}

function Name({ node }) {
  const key = node.key ?? null;
  return (
    <>
      <Strong>{typeOf(node)}</Strong>{' '}
      {key ? <><Link href={node.url} openNewTab>{key}</Link>{' '}</> : null}
      {node.title ? (!key && node.url ? <Link href={node.url} openNewTab>{node.title}</Link> : node.title) : null}
      {node.kind === 'comment' && node.url ? <Link href={node.url} openNewTab>Open</Link> : null}
    </>
  );
}

function Tag({ node, colors, isCause }) {
  if (!isCause) return <Text size="small" color="color.text.subtle">{tagOf(node)}</Text>;
  return (
    <Box xcss={xcss({ backgroundColor: colors.bold, borderRadius: 'radius.small', paddingInline: 'space.075', paddingBlock: 'space.025' })}>
      <Text size="small" weight="semibold" color={colors.onBold}>{tagOf(node)}</Text>
    </Box>
  );
}

function Marked({ parts }) {
  return <>{parts.map(({ text, match }, index) => (match ? <Strong key={index}>{text}</Strong> : text))}</>;
}
