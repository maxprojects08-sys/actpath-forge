// Test double for @forge/bridge: tests set globalThis.__invoke to answer resolver calls.
export const invoke = (key, payload) => globalThis.__invoke(key, payload);
// router.open: tests read globalThis.__opened to see what the app tried to open.
export const router = {
  open: async (url) => { (globalThis.__opened ??= []).push(url); },
  getUrl: async (location) => globalThis.__moduleUrl?.(location) ?? null,
};
// rovo: a site without Rovo, unless a test sets globalThis.__rovo to a function that receives what the app opens.
export const rovo = { isEnabled: async () => Boolean(globalThis.__rovo), open: async (payload) => { globalThis.__rovo(payload); } };
