import React from 'react';
import { Box, Text } from '@forge/react';

/**
 * `Text` in a box of its own. Jira and Confluence put 12 px above every paragraph that has another box before it in the
 * same parent, which pushes it away from the icon, the label or the line it belongs to. Alone in its box a paragraph has
 * nothing before it, so the distance is the one the layout asks for. Use it in rows and tight stacks as you would `Text`.
 * @param {any} props
 */
export const BoxedText = (props) => <Box><Text as="p" {...props} /></Box>;
