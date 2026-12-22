// Preview screens of the extra features, by the names in feature-states.js.
import { screens as graphImpact } from './features/graph-impact.jsx';
import { screens as quiz } from './features/quiz.jsx';
import { screens as route } from './features/route.jsx';
import { screens as shipVersion } from './features/ship-version.jsx';
import { screens as xray } from './features/xray.jsx';

export const featureScreens = { ...route, ...shipVersion, ...graphImpact, ...xray, ...quiz };
