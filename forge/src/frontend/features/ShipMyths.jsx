// "What does not help": the changes many teams believe in. The engine ran on each of them like on every other version.
import React, { useState } from 'react';
import { Box, Button, Heading, Icon, Inline, Link, Stack, Text, xcss } from '@forge/react';
import { BoxedText } from '../components/BoxedText.jsx';
import { eurlexUrlFor, plural } from '../components/model.js';
import { verdictLine } from './lines.js';

// In a narrow window every answer goes under its change, also under a short one.
const change = xcss({ flexGrow: 1, width: '0px', minWidth: '200px' });

/** @param {{ items: { id: string, title: string, because: string, cites?: string, result: any }[] }} props */
export function ShipMyths({ items }) {
  const [why, setWhy] = useState(false);
  return (
    <Box testId="actpath-ship-myths" xcss={{ backgroundColor: 'color.background.neutral', borderRadius: 'radius.large', padding: 'space.200' }}>
      <Stack space="space.150">
        <Heading as="h4" size="xsmall">What does not help</Heading>
        {items.map((item) => {
          const line = verdictLine(item.result);
          return (
            <Inline key={item.id} space="space.100" alignBlock="start">
              <Box xcss={{ paddingBlockStart: 'space.025' }}>
                <Icon glyph="cross" size="small" label="" color={/** @type {any} */ (line?.colors.text.replace('color.text', 'color.icon'))} />
              </Box>
              <Box xcss={{ flexGrow: 1, width: '0px' }}>
                <Stack space="space.025">
                  <Inline space="space.100" rowSpace="space.025" alignBlock="center" shouldWrap>
                    <Box xcss={change}><Text weight="medium">{item.title}</Text></Box>
                    <BoxedText size="small" weight="bold" color={line?.colors.text}>{`Still ${line?.short.toLowerCase()}${line?.rank ? `, ${plural(item.result.duty_count, 'duty', 'duties')}` : ''}`}</BoxedText>
                  </Inline>
                  {why ? (
                    <BoxedText size="small">{`${item.because} `}{item.cites ? <Link href={eurlexUrlFor(item.cites)} openNewTab>{item.cites}</Link> : null}</BoxedText>
                  ) : null}
                </Stack>
              </Box>
            </Inline>
          );
        })}
        <Box><Button spacing="compact" onClick={() => setWhy(!why)}>{why ? 'Hide the reasons' : 'Show why'}</Button></Box>
      </Stack>
    </Box>
  );
}
