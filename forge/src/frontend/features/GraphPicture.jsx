// The picture of the graph: the work item and its linked items as nodes on one line, drawn with boxes. The line to the
// items that changed the outcome takes the colour of the verdict; the words on each node say the same without colour.
import React from 'react';
import { Box, Button, Icon, Inline, Link, Stack, Strong, Text, xcss } from '@forge/react';
import { lawOf, meaningOf, shortName, tagOf, typeOf } from './graphStory.js';

const GREY = 'color.border';
const GLYPHS = { workItem: 'issue', comment: 'comment', goal: 'flag-filled', page: 'page', pullRequest: 'bitbucket-pullrequests', rest: 'more' };
/** Quiet nodes drawn one by one; with more of them, the others share one node. */
const QUIET_NODES = 4;

const line = (side, color) => ({ [`border${side}Width`]: 'border.width.selected', [`border${side}Style`]: 'solid', [`border${side}Color`]: color });

/** The line from the node above down to an arm at this node, and on to the next node when there is one. */
function Rail({ height, trunk, arm, below }) {
  return (
    <Stack>
      <Box xcss={xcss({ width: '20px', minWidth: '20px', height, ...line('Left', trunk), ...line('Bottom', arm) })} />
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

/** Items that changed the outcome first; quiet ones after them, the last ones folded into the group that was tested together. */
function nodesOf(items, rest) {
  const causes = items.filter((item) => item.effect);
  const quiet = items.filter((item) => !item.effect);
  const fold = quiet.length + (rest && !rest.effect ? 1 : 0) > QUIET_NODES ? quiet.splice(QUIET_NODES - 1) : [];
  if (!rest && !fold.length) return [...causes, ...quiet];
  const group = { id: 'rest', kind: 'rest', count: fold.length + (rest?.count ?? 0), effect: rest?.effect ?? fold.find(({ effect }) => effect === undefined)?.effect ?? null };
  return group.effect ? [...causes, group, ...quiet] : [...causes, ...quiet, group];
}

/**
 * @param {{ impact: any, colors: any, leftOut: string | null, onLeaveOut: (id: string | null) => any }} props
 *   `leftOut` is the id of the item the reader took out to see the verdict without it.
 */
export function GraphPicture({ impact, colors, leftOut, onLeaveOut }) {
  const nodes = nodesOf(impact.items, impact.rest);
  const lit = nodes.map((node) => Boolean(node.effect) && node.id !== leftOut);
  const last = lit.lastIndexOf(true);
  return (
    <Stack testId="actpath-graph-picture">
      <Box><Box xcss={root}><Text weight="medium">{`This work item, ${impact.issueKey}`}</Text></Box></Box>
      <Box xcss={tree}>
        {nodes.map((node, index) => (
          <Inline key={node.id} alignBlock="stretch">
            <Rail height={node.effect ? '32px' : '19px'} trunk={index <= last ? colors.border : GREY} arm={lit[index] ? colors.border : GREY}
              below={index === nodes.length - 1 ? null : index < last ? colors.border : GREY} />
            <Box xcss={fill}>
              {node.effect
                ? <Cause node={node} tag={tagOf(node, impact.all)} colors={colors} isOut={node.id === leftOut} onLeaveOut={onLeaveOut} />
                : <Quiet node={node} />}
            </Box>
          </Inline>
        ))}
      </Box>
    </Stack>
  );
}

const quiet = xcss({ paddingLeft: 'space.100', paddingTop: 'space.100' });
const indent = xcss({ paddingLeft: 'space.250' });

/** A linked item that made no difference, on two quiet lines. */
function Quiet({ node }) {
  return (
    <Box xcss={quiet}>
      <Name node={node} />
      <Box xcss={indent}><Text size="small" color="color.text.subtle">{tagOf(node, null)}</Text></Box>
    </Box>
  );
}

/** A linked item that changed the outcome: what it says, the words the rules matched, and the law they led to. */
function Cause({ node, tag, colors, isOut, onLeaveOut }) {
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
        {node.quote ? <Text>{'“'}<Marked parts={node.quote} />{'”'}</Text> : null}
        {node.words?.length ? <Stack space="space.050">{node.words.map((word) => <Word key={word.phrase} word={word} />)}</Stack> : null}
        {node.without ? (
          <Box>
            <Button spacing="compact" onClick={() => onLeaveOut(isOut ? null : node.id)}>{isOut ? `Put ${shortName(node)} back` : `Leave out ${shortName(node)}`}</Button>
          </Box>
        ) : null}
      </Stack>
    </Box>
  );
}

/** A matched phrase and what it means: the provision, linked, with the first words of the official text. */
function Word({ word }) {
  const law = lawOf(word.provision);
  return (
    <Text size="small">
      {`“${word.phrase}” → `}
      {law ? <><Link href={law.url} openNewTab>{meaningOf(word)}</Link>{`: “${law.text}”`}</> : meaningOf(word)}
    </Text>
  );
}

/** @param {{ node: any, color?: any }} props */
function Name({ node, color = 'color.icon.subtle' }) {
  const title = node.marks ? <Marked parts={node.marks} /> : node.title;
  return (
    <Inline space="space.075" alignBlock="center">
      <Icon glyph={GLYPHS[node.kind]} label="" size="small" color={color} />
      <Text>
        {node.kind === 'rest' ? `${node.count} more linked items` : null}
        {node.kind === 'workItem' ? <>{typeOf(node)} <Opens url={node.url}>{node.key}</Opens> {title}</> : null}
        {/* The words of a comment that changed the outcome are quoted right below, so its name is enough here. */}
        {node.kind === 'comment' ? node.effect ? <Opens url={node.url}>Comment</Opens> : <>Comment <Opens url={node.url}>{`“${node.title}”`}</Opens></> : null}
        {['goal', 'page', 'pullRequest'].includes(node.kind) ? <>{typeOf(node)} <Opens url={node.url}>{title}</Opens></> : null}
      </Text>
    </Inline>
  );
}

function Opens({ url, children }) {
  return url ? <Link href={url} openNewTab>{children}</Link> : <>{children}</>;
}

/** Text with some words in bold. @param {{ parts: { text: string, match: boolean }[] }} props */
export function Marked({ parts }) {
  return <>{parts.map(({ text, match }, index) => (match ? <Strong key={index}>{text}</Strong> : text))}</>;
}
