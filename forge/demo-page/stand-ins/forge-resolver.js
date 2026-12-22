// @forge/resolver on the web page: src/index.js defines its resolvers here, and stand-ins/forge-bridge.js calls them.
export const resolvers = new Map();

class Resolver {
  define(key, handler) { resolvers.set(key, handler); return this; }
  getDefinitions() { return async () => undefined; }
}
export default { default: Resolver };
