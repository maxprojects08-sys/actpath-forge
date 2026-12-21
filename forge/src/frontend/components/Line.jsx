import React from 'react';
import { Text } from '@forge/react';

/**
 * A line of text inside a tile, a table cell or a row, with the props of `Text`. It is a span: Jira and Confluence put
 * 12 px above every paragraph that is not the first in its box, which would push it away from the icon, badge or line
 * it belongs to.
 * @param {any} props
 */
export const Line = (props) => <Text as="span" {...props} />;
