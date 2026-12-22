// @forge/kvs on the web page: a map in this tab's memory. It is gone when the tab closes.
const entries = new Map();

export const kvs = {
  get: async (key) => structuredClone(entries.get(key)),
  set: async (key, value, { keyPolicy } = {}) => {
    if (keyPolicy === 'FAIL_IF_EXISTS' && entries.has(key)) throw new Error('KEY_ALREADY_EXISTS');
    entries.set(key, structuredClone(value));
  },
  delete: async (key) => { entries.delete(key); },
};
export default kvs;
