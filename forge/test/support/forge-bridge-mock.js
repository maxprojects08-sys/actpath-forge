// Test double for @forge/bridge: tests set globalThis.__invoke to answer resolver calls.
export const invoke = (key, payload) => globalThis.__invoke(key, payload);
// router.open: tests read globalThis.__opened to see what the app tried to open.
export const router = {
  open: async (url) => { (globalThis.__opened ??= []).push(url); },
  getUrl: async (location) => globalThis.__moduleUrl?.(location) ?? null,
};
