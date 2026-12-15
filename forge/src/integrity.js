// Integrity helpers shared by the review, the workflow gate and stale detection.
// The hash is always of the item's OWN text (describe(summary, body) for Jira, page.text for Confluence), never the
// Teamwork Graph-enriched text, which changes on its own.
import { createHash } from 'node:crypto';

/** SHA-256 hex of the text, whitespace collapsed, so re-formatting alone does not change it. */
export function textHash(text) {
  return createHash('sha256').update(String(text ?? '').replace(/\s+/g, ' ').trim()).digest('hex');
}

/**
 * A looser fingerprint for "editorial" edits: case, punctuation and spacing are ignored, words and numbers are not.
 * Fixing "Ranks CVs." to "ranks CVs" keeps a result and its review; changing a word or a number does not.
 */
export function textKey(text) {
  const loose = String(text ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(loose).digest('hex');
}

/** Both fingerprints of a text, as stored on saved results and reviews. */
export function fingerprint(text) {
  return { textHash: textHash(text), textKey: textKey(text) };
}

/**
 * True when a saved record carries a hash and the item's current text no longer matches it. `current` is the
 * current text's hash, or its fingerprint ({textHash, textKey}): then an edit that only changed case, punctuation or
 * spacing (same textKey) does not count, when the record has a textKey too.
 */
export function isStale(saved, current) {
  const hash = typeof current === 'string' ? current : current?.textHash;
  if (!saved?.textHash || !hash || saved.textHash === hash) return false;
  const key = typeof current === 'string' ? null : current?.textKey;
  return !(saved.textKey && key && saved.textKey === key);
}
