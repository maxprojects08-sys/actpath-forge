// Plain text from Jira's Atlassian Document Format and Confluence storage format, for the classifier.

const MAX_CHARS = 9000;

const BLOCKS = new Set([
  'paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock', 'tableRow', 'panel', 'rule', 'expand', 'taskItem',
  'decisionItem', 'mediaSingle',
]);

/** Flatten an ADF document (Jira description, comment) to plain text, one block per line. */
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'text' && typeof n.text === 'string') out.push(n.text);
    else if (n.type === 'hardBreak') out.push('\n');
    // People's names stay in Jira: a mention is sent to the classifier as a neutral placeholder.
    else if (n.type === 'mention') out.push('@person');
    else if (n.type === 'inlineCard' || n.type === 'blockCard') out.push(n.attrs?.url ?? '');
    // ADF renders the short name when the optional Unicode text is absent.
    else if (n.type === 'emoji') out.push(n.attrs?.text ?? n.attrs?.shortName ?? '');
    else if (n.type === 'status') out.push(n.attrs?.text ?? '');
    if (Array.isArray(n.content)) {
      n.content.forEach((child, i) => {
        walk(child);
        if (n.type === 'tableRow' && i < n.content.length - 1) out.push(' | ');
      });
    }
    if (BLOCKS.has(n.type)) out.push('\n');
  };
  walk(node);
  return tidy(out.join(''));
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };

/** Flatten Confluence storage-format XHTML to plain text, keeping paragraph and list breaks. */
export function storageToText(xhtml) {
  if (!xhtml) return '';
  return tidy(String(xhtml)
    .replace(/<ac:structured-macro[^>]*ac:name="(?:code|noformat)"[\s\S]*?<\/ac:structured-macro>/g, '\n')
    .replace(/<(?:script|style)[\s\S]*?<\/(?:script|style)>/gi, '')
    .replace(/<\/(?:p|h[1-6]|li|tr|div|blockquote|pre|table)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m));
}

function tidy(text) {
  return text
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Title plus body, cut to what the classifier accepts. */
export function describe(title, body) {
  return describeWithLimit(title, body).text;
}

/** Report clipping directly: a literal ellipsis in a complete description is not a warning. */
export function describeWithLimit(title, body) {
  const text = [title, body].filter((part) => part && String(part).trim()).join('\n\n');
  if (text.length <= MAX_CHARS) return { text, textTruncated: false };
  // Keep the UTF-16 budget without sending half a surrogate pair to the API.
  const end = text.codePointAt(MAX_CHARS - 1) > 0xffff ? MAX_CHARS - 1 : MAX_CHARS;
  return { text: `${text.slice(0, end)}…`, textTruncated: true };
}
