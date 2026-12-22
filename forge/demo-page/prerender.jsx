// Draws the page in Node with the first ticket answered, so that index.html already says everything before any script
// runs: for slow connections, for browsers without JavaScript and for whoever reads the page as text.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import '../src/index.js';
import { Page } from './page.jsx';
import { printedRules } from './ui/forge-react.jsx';

export const drawn = { html: renderToStaticMarkup(<Page />), css: printedRules() };
