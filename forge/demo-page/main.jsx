import React from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.js'; // defines the app's resolvers, which the page runs in the browser
import { Page } from './page.jsx';

const page = document.getElementById('page');
const box = page.querySelector('textarea');
/** What the visitor did on the page while this script was on its way: the words in the box, and the button to check them. */
const early = { draft: box?.value ?? '', caret: document.activeElement === box ? box.selectionEnd : null, asked: 'asked' in document.documentElement.dataset };
createRoot(page).render(<Page early={early} />);
