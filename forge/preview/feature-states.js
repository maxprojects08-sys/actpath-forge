// Preview states of the extra features: how the browser runner reaches each one ({ action?, ready, wide? }), by name.
// The matching screens are in features.jsx. Plain JavaScript, because the Playwright spec imports it too.
import { states as graphImpact } from './features/graph-impact.states.js';
import { states as quiz } from './features/quiz.states.js';
import { states as route } from './features/route.states.js';
import { states as shipVersion } from './features/ship-version.states.js';
import { states as xray } from './features/xray.states.js';

export const featureStates = { ...route, ...shipVersion, ...graphImpact, ...xray, ...quiz };
