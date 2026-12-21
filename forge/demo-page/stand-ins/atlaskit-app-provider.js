// Stands in for @atlaskit/app-provider: the page has one theme and no router, so links are plain links.
export const useRouterLink = () => undefined;
export const useColorMode = () => 'light';
export const useIsInsideThemeProvider = () => false;
export const ThemeProvider = ({ children }) => children;
