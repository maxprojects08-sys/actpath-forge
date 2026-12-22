// Atlassian's design tokens: light colours, spacing, shape, typography and motion, from the @atlaskit/tokens version
// the components themselves depend on.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export function themeCss(modules) {
  const dir = path.join(modules, '@atlaskit/button/node_modules/@atlaskit/tokens/dist/esm/artifacts/themes');
  const theme = (name) => {
    const source = readFileSync(path.join(dir, `${name}.js`), 'utf8');
    return JSON.parse(source.slice(source.indexOf('export default ') + 15).trim().replace(/;$/, ''));
  };
  return ['atlassian-light', 'atlassian-spacing', 'atlassian-shape', 'atlassian-typography', 'atlassian-motion'].map(theme).join('\n');
}
