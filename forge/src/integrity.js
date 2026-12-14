// Fingerprints of the text a result was saved for, so a later edit is noticed.
// The hash covers the item's OWN text (describe(summary, body) for Jira, describe(title, body) for Confluence), never
// the Teamwork Graph context, which changes on its own. Only the hash is stored, never the text.
import { createHash } from 'node:crypto';

/** SHA-256 hex of the text with whitespace collapsed, so re-formatting alone does not count as an edit. */
export function textHash(text) {
  return createHash('sha256').update(String(text ?? '').replace(/\s+/g, ' ').trim()).digest('hex');
}

/** True when a saved result (or review) was made for a different text than the current one. Unknown counts as fresh. */
export function isStale(saved, currentHash) {
  return Boolean(saved?.textHash && currentHash && saved.textHash !== currentHash);
}
