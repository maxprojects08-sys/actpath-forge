import React from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.js'; // defines the app's resolvers, which the page runs in the browser
import { Page } from './page.jsx';

createRoot(document.getElementById('page')).render(<Page />);
