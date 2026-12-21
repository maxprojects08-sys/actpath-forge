import React from 'react';
import { Box, Heading, Icon, Inline, Pressable, Stack, Text, Tile, xcss } from '@forge/react';
import { optionNote } from './model.js';

const card = xcss({
  backgroundColor: 'color.background.information',
  borderColor: 'color.border.information',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.200',
});
const choice = {
  width: '100%',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: /** @type {const} */ ('solid'),
  borderRadius: 'radius.large',
  padding: 'space.150',
};
const active = xcss({
  ...choice,
  backgroundColor: 'elevation.surface',
  ':hover': { backgroundColor: 'elevation.surface.hovered' },
  ':active': { backgroundColor: 'elevation.surface.pressed' },
});
const disabled = xcss({ ...choice, backgroundColor: 'color.background.disabled' });
const wide = xcss({ width: '100%' });

/**
 * The one decisive question ActPath could not answer from the text. Each option is a real button (keyboard and
 * screen-reader friendly), all of them alike, so that none is suggested; choosing one resends its facts as answers.
 * Nothing is guessed on the user's behalf.
 */
/** @param {{ question: any, onAnswer?: (option: any) => any, isBusy?: boolean }} props */
export function QuestionCard({ question, onAnswer, isBusy = false }) {
  if (!question) return null;
  return (
    <Box xcss={card} testId="actpath-question">
      <Stack space="space.200">
        <Inline space="space.150" alignBlock="start">
          <Tile size="large" label="" backgroundColor="color.background.information.bold"><Icon glyph="question-circle" label="" color="color.icon.inverse" /></Tile>
          <Stack space="space.025" grow="fill">
            <Text as="span" weight="medium">One question before the verdict</Text>
            <Heading as="h2" size="medium">{question.question}</Heading>
          </Stack>
        </Inline>
        <Stack space="space.100">
          {(question.options ?? []).map((option) => {
            const note = optionNote(option);
            return (
              <Pressable key={option.value} xcss={isBusy ? disabled : active} isDisabled={isBusy} onClick={() => onAnswer?.(option)}>
                <Inline space="space.100" alignBlock="center">
                  <Box xcss={wide}>
                    <Stack space="space.025">
                      <Text as="span" weight="medium">{option.label}</Text>
                      {note ? <Text as="span" size="small" color="color.text.subtle">{note}</Text> : null}
                    </Stack>
                  </Box>
                  <Icon glyph="chevron-right" size="small" label="" color="color.icon.subtle" />
                </Inline>
              </Pressable>
            );
          })}
        </Stack>
        <Text as="span" size="small" color="color.text.subtle">The answer decides which part of the EU AI Act applies, so ActPath asks instead of guessing.</Text>
      </Stack>
    </Box>
  );
}
