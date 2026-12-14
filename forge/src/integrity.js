// Integrity helpers shared by the review, the workflow gate and stale detection.
// The hash is always of the item's OWN text (describe(summary, body) for Jira, page.text for Confluence), never the
// Teamwork Graph-enriched text, which changes on its own.
import { createHash } from 'node:crypto';

/** SHA-256 hex of the text, whitespace collapsed, so re-formatting alone does not change it. */
export function textHash(text) {
  return createHash('sha256').update(String(text ?? '').replace(/\s+/g, ' ').trim()).digest('hex');
}

/** True when a saved record carries a hash and the item's current text no longer matches it. */
export function isStale(saved, currentHash) {
  return Boolean(saved?.textHash && currentHash && saved.textHash !== currentHash);
}
