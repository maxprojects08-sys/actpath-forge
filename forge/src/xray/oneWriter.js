// One writer at a time for a work item, so that two people who add the same finding at the same moment do not write its
// comment twice.
import { kvs } from '@forge/kvs';

/** Forge stops a call after 25 seconds, so a lock older than this was left behind by one that was stopped. */
const DEAD_AFTER_MS = 30_000;
const ONLY_ONCE = { keyPolicy: /** @type {const} */ ('FAIL_IF_EXISTS'), ttl: { value: 1, unit: /** @type {const} */ ('MINUTES') } };

/**
 * Run `write`, or return null when somebody else is writing to the same work item right now.
 * @template T
 * @param {string} issueId
 * @param {() => Promise<T>} write
 * @returns {Promise<T | null>}
 */
export async function oneWriter(issueId, write) {
  const lock = `xray-save:${issueId}`;
  const holder = () => kvs.get(lock).catch(() => null);
  const earlier = await holder();
  if (earlier && earlier.until <= Date.now()) await kvs.delete(lock).catch(() => {});
  try { await kvs.set(lock, { until: Date.now() + DEAD_AFTER_MS }, ONLY_ONCE); } catch {
    // Without a holder app storage itself failed. That must not stop a save: the caller still looks for a saved result first.
    if (await holder()) return null;
  }
  try { return await write(); } finally { await kvs.delete(lock).catch(() => {}); }
}
