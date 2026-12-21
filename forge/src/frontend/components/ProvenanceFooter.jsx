import React from 'react';
import { Box, Link, Stack, Text, xcss } from '@forge/react';
import { DATA_NOTICE, provenanceSentence } from './model.js';

const DEFAULT_DISCLAIMER = 'Legal information, not legal advice. Check the cited articles before relying on this result.';

const footer = xcss({
  borderTopWidth: 'border.width',
  borderTopStyle: 'solid',
  borderTopColor: 'color.border',
  paddingBlockStart: 'space.150',
});

/** Where the answer came from, and the lines every ActPath screen ends with, small and quiet. */
/** @param {{ provenance?: any, disclaimer?: string, webAppUrl?: string, dataNotice?: boolean }} props */
export function ProvenanceFooter({ provenance, disclaimer, webAppUrl, dataNotice = true }) {
  const sentence = provenanceSentence(provenance);
  return (
    <Box xcss={footer}>
      <Stack space="space.050">
        <Text as="span" size="small" color="color.text.subtle">{`${disclaimer || DEFAULT_DISCLAIMER}${sentence ? ` ${sentence}` : ''}`}</Text>
        {dataNotice ? <Text as="span" size="small" color="color.text.subtle">{DATA_NOTICE}</Text> : null}
        {webAppUrl ? <Text as="span" size="small"><Link href={webAppUrl} openNewTab>Open ActPath for the full evidence graph</Link></Text> : null}
      </Stack>
    </Box>
  );
}
