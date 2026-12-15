const GENESIS = '0'.repeat(64);
const UNSIGNED_TRAILER = '# actpath-signature none (no signing key configured)';
const TRAILER = /^# actpath-signature v1 alg=Ed25519 key=([a-f0-9]{16}) sha256=([a-f0-9]{64}) sig=([A-Za-z0-9+/]{86}==)$/;
const hex = (data) => Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, '0')).join('');
const decodeBase64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const digest = async (data) => hex(await crypto.subtle.digest('SHA-256', data));

function splitTrailer(text) {
  const last = /(?:^|(?<=\n))(# actpath-signature[^\r\n]*)(?:\r?\n)?$/.exec(text);
  return last ? { csv: text.slice(0, last.index), trailer: last[1] } : { csv: text, trailer: null };
}

async function verifyTrailer(text, pem) {
  pem ??= '';
  const { csv, trailer } = splitTrailer(text);
  if (!trailer || trailer === UNSIGNED_TRAILER) return { status: 'unsigned' };
  const match = TRAILER.exec(trailer);
  if (!match) return { status: 'invalid', reason: 'Malformed signature trailer' };
  const [, fingerprint, expectedDigest, signature] = match;
  const bytes = new TextEncoder().encode(csv);
  if (await digest(bytes) !== expectedDigest) return { status: 'invalid', reason: 'SHA-256 mismatch' };
  let key;
  try {
    const body = /^-----BEGIN PUBLIC KEY-----\s+([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----$/.exec(pem.trim())?.[1];
    if (!body) return { status: 'invalid', reason: 'An Ed25519 public key is required' };
    key = await crypto.subtle.importKey('spki', decodeBase64(body.replace(/\s/g, '')), 'Ed25519', true, ['verify']);
  } catch (error) {
    return error.name === 'NotSupportedError'
      ? { status: 'unsupported', reason: 'This browser cannot check Ed25519 signatures; the chain check still ran' }
      : { status: 'invalid', reason: 'An Ed25519 public key is required' };
  }
  const raw = await crypto.subtle.exportKey('raw', key);
  if ((await digest(raw)).slice(0, 16) !== fingerprint || !await crypto.subtle.verify('Ed25519', key, decodeBase64(signature), bytes)) {
    return { status: 'invalid', reason: 'Signature does not match the published ActPath key' };
  }
  return { status: 'valid', fingerprint };
}
// Must match src/decisions.js: SHA-256 over these fields, in this order, as a JSON array.
const FIELDS = ['seq', 'at', 'action', 'actor', 'riskLabel', 'plainLabel', 'textHash', 'note', 'prev'];

async function entryHash(entry) {
  const bytes = new TextEncoder().encode(JSON.stringify(FIELDS.map((f) => entry[f] ?? null)));
  return digest(bytes);
}

function parseCsv(text) {
  const src = String(text).replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v !== ''));
}

const unguard = (value) => (/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value);

async function verifyRow(record) {
  const raw = record['Decision log (JSON)'];
  if (!raw) return { status: 'no-log', problems: [] };
  const problems = [];
  let log;
  try { log = JSON.parse(raw); } catch { return { status: 'failed', problems: ['The decision log is not valid JSON.'] }; }
  const entries = Array.isArray(log?.entries) ? log.entries : [];
  let prev = log?.anchor ?? GENESIS;
  let seq = null;
  for (const entry of entries) {
    if (seq !== null && entry.seq !== seq + 1) problems.push(`entry ${entry.seq} does not follow entry ${seq} (missing or reordered)`);
    if (entry.prev !== prev) problems.push(`entry ${entry.seq} does not point to the entry before it`);
    if ((await entryHash(entry)) !== entry.hash) problems.push(`entry ${entry.seq} was changed after it was written`);
    prev = entry.hash;
    seq = entry.seq;
  }
  const head = entries.at(-1)?.hash ?? '';
  if (record['Latest log hash'] && record['Latest log hash'] !== head) problems.push('the latest hash in the row is not the end of the chain');
  if (record['Decision log entries'] && Number(record['Decision log entries']) !== entries.length) problems.push('the entry count in the row does not match the chain');
  const lastSave = [...entries].reverse().find((e) => e.action === 'saved');
  if (lastSave) {
    if (record['Risk level'] && record['Risk level'] !== lastSave.riskLabel) problems.push(`the row says ${record['Risk level']}, the last recorded save says ${lastSave.riskLabel}`);
    const fingerprint = record['Text fingerprint (SHA-256)'];
    if (fingerprint && lastSave.textHash && fingerprint !== lastSave.textHash) problems.push('the text fingerprint is not the one of the last recorded save');
  }
  return { status: problems.length ? 'failed' : 'ok', problems, entries: entries.length };
}

async function verifyCsv(text) {
  const [header, ...rows] = parseCsv(splitTrailer(text).csv);
  if (!header?.includes('Decision log (JSON)')) throw new Error('This is not an ActPath evidence export with decision logs (no "Decision log (JSON)" column).');
  const out = [];
  for (const [index, cells] of rows.entries()) {
    const record = Object.fromEntries(header.map((name, i) => [name, unguard(cells[i] ?? '')]));
    out.push({ row: index + 2, id: record['Key or page id'], name: record.Name, ...(await verifyRow(record)) });
  }
  return out;
}

export { verifyCsv, verifyTrailer, entryHash, parseCsv, splitTrailer };
