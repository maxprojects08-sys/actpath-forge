// Hash-chained decision log, one per work item or page. Every save, edit-after-save and review adds an entry
// whose hash covers the entry and the previous hash, so changing, removing or reordering an entry breaks the chain.
// The log lives in Forge app storage, which people cannot write through Jira or Confluence; the result saved on the
// work item (issue property, label) can be edited by anyone with edit rights, and "Verify" shows when it no longer
// matches the last recorded decision. Entries hold no names and no text: the action, the verdict, the text
// fingerprint and the time. Who did it is in Jira's and Confluence's own history (the save comment, the edit).
import { createHash } from 'node:crypto';
import { kvs } from '@forge/kvs';

export const GENESIS = '0'.repeat(64);
/** At most this many entries are kept; older ones are dropped and the chain is then verified from `anchor`. */
export const MAX_ENTRIES = 300;
const ACTIONS = new Set(['saved', 'edited', 'edit-reverted', 'reviewed', 'review-withdrawn', 'dossier', 'gate-policy']);

let store = { get: (key) => kvs.get(key), set: (key, value) => kvs.set(key, value) };
/** Replace the store (tests). */
export function setDecisionStore(next) { store = next; }

/** Storage key of a log: one per Jira work item (by id, which survives a move) or Confluence page. */
export function logKey(kind, id) {
  if (!['issue', 'page'].includes(kind) || !/^\d+$/.test(String(id ?? ''))) throw new Error(`No decision log for ${kind} ${id}`);
  return `decisions:${kind}:${id}`;
}

const FIELDS = ['seq', 'at', 'action', 'actor', 'riskLabel', 'plainLabel', 'textHash', 'note', 'prev'];

/** Hash of an entry: SHA-256 over its fields in a fixed order, previous hash included. */
export function entryHash(entry) {
  const canonical = JSON.stringify(FIELDS.map((f) => entry[f] ?? null));
  return createHash('sha256').update(canonical).digest('hex');
}

/** The next entry after `log` (pure). */
export function nextEntry(log, { action, actor = 'user', riskLabel = null, plainLabel = null, textHash = null, note = null }, now = new Date()) {
  if (!ACTIONS.has(action)) throw new Error(`Unknown decision action ${action}`);
  const entries = log?.entries ?? [];
  const last = entries[entries.length - 1];
  const entry = {
    seq: last ? last.seq + 1 : 1,
    at: now.toISOString(),
    action,
    actor: actor === 'app' ? 'app' : 'user',
    riskLabel,
    plainLabel,
    textHash,
    note: note ? String(note).slice(0, 200) : null,
    prev: last ? last.hash : (log?.anchor ?? GENESIS),
  };
  return { ...entry, hash: entryHash(entry) };
}

/** Add a chained entry to a log value before writing it to storage. */
export function withDecision(log = { v: 1, anchor: GENESIS, entries: [] }, decision, now = new Date()) {
  const entry = nextEntry(log, decision, now);
  let entries = [...(log.entries ?? []), entry];
  let anchor = log.anchor ?? GENESIS;
  if (entries.length > MAX_ENTRIES) {
    const dropped = entries.slice(0, entries.length - MAX_ENTRIES);
    anchor = dropped[dropped.length - 1].hash;
    entries = entries.slice(-MAX_ENTRIES);
  }
  // Whoever saved last, for separation of duties. Kept beside the entries, so it is never shown or exported with them.
  const savedBy = decision.action === 'saved' ? decision.savedBy : log.savedBy;
  return { log: { v: 1, anchor, entries, ...(savedBy ? { savedBy } : {}) }, entry };
}

/** Add an entry to the log of a work item or page. Returns the new entry. */
export async function appendDecision(kind, id, decision, now = new Date()) {
  const key = logKey(kind, id);
  const { log, entry } = withDecision((await store.get(key)) ?? undefined, decision, now);
  await store.set(key, log);
  return entry;
}

/** Best effort: a save must not fail because the log could not be written; the gap shows on Verify. */
export async function recordDecision(kind, id, decision) {
  try { return id ? await appendDecision(kind, id, decision) : null; } catch (error) {
    console.error('ActPath decision log not written', error?.message ?? error);
    return null;
  }
}

/** Fill in who made the last save, when that was only known afterwards. Best effort, like recordDecision. */
export async function recordSaver(kind, id, savedBy) {
  try {
    const log = id ? await readDecisions(kind, id) : null;
    if (log) await store.set(logKey(kind, id), { ...log, savedBy });
  } catch (error) { console.error('ActPath decision log not written', error?.message ?? error); }
}

export async function readDecisions(kind, id) {
  return (await store.get(logKey(kind, id))) ?? null;
}

/** The last result ActPath saved on an item according to its log, or null when it never recorded one. */
export function recordedSave(log) {
  return (log?.entries ?? []).findLast(({ action }) => action === 'saved') ?? null;
}

/** Problems in the chain itself (pure): edited entries, removed or reordered ones. Empty when intact. */
export function chainProblems(log) {
  const problems = [];
  let prev = log?.anchor ?? GENESIS;
  let seq = null;
  for (const entry of log?.entries ?? []) {
    if (seq !== null && entry.seq !== seq + 1) problems.push(`Entry ${entry.seq} does not follow entry ${seq}: an entry is missing or out of order.`);
    if (entry.prev !== prev) problems.push(`Entry ${entry.seq} does not point to the entry before it.`);
    if (entryHash(entry) !== entry.hash) problems.push(`Entry ${entry.seq} was changed after it was written.`);
    prev = entry.hash;
    seq = entry.seq;
  }
  return problems;
}

/**
 * Verify a log against what is saved on the item now and the item's current text fingerprint.
 * Returns { status: 'intact' | 'broken' | 'mismatch' | 'empty', ... } with plain-English findings.
 * `agentSaves`: the Rovo agent and MCP clients can save on this item. When they run in the Confluence installation the
 * log, which is in Jira's storage, does not see it, so a difference is not always somebody's edit.
 */
export function verifyDecisions(log, saved, currentHash, { agentSaves = false } = {}) {
  const orByAgent = agentSaves ? 'by the Rovo agent or an MCP client running in Confluence' : '';
  const entries = log?.entries ?? [];
  if (!entries.length) {
    return {
      status: 'empty', count: 0, head: null, entries: [],
      findings: [saved?.riskLabel ? 'A result is saved here, but no decision was recorded for it (it was saved before the log existed' + (orByAgent && `, or ${orByAgent}`) + '). Save again to start the log.' : 'No decisions recorded yet.'],
    };
  }
  const problems = chainProblems(log);
  const lastSave = recordedSave(log);
  const findings = [];
  let status = problems.length ? 'broken' : 'intact';
  if (problems.length) findings.push(...problems);
  else findings.push(`All ${entries.length} entries are unchanged and in order.`);
  if (lastSave && saved) {
    if (saved.riskLabel !== lastSave.riskLabel || (saved.textHash && saved.textHash !== lastSave.textHash)) {
      if (status === 'intact') status = 'mismatch';
      findings.push(`The result saved on this item (${saved.riskLabel ?? 'none'}) is not the last recorded decision (${lastSave.riskLabel}): it was changed outside ActPath${orByAgent && `, or saved ${orByAgent}. Save it here to record it`}.`);
    } else findings.push('The saved result matches the last recorded decision.');
  } else if (lastSave && !saved) {
    if (status === 'intact') status = 'mismatch';
    findings.push('A decision was recorded, but the saved result has been removed from this item.');
  }
  if (lastSave && currentHash && lastSave.textHash && currentHash !== lastSave.textHash) {
    findings.push('The text has been edited since the last save, so the recorded decision is for an earlier version.');
  }
  return {
    status,
    count: entries.length,
    head: entries[entries.length - 1].hash,
    entries: entries.map(({ seq, at, action, actor, riskLabel, plainLabel, hash }) => ({ seq, at, action, actor, riskLabel, plainLabel, hash: hash.slice(0, 12) })),
    findings,
  };
}
