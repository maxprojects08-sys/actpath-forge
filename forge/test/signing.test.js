import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { serveExport, setExportStore, stashExport, toCsv } from '../src/evidence.js';
import { loadKey, publicKeyFingerprint, signExport, splitTrailer, verifyTrailer } from '../src/signing.js';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const pem = publicKey.export({ type: 'spki', format: 'pem' });
const encoded = Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64');
const csv = toCsv([['Jira', 'DEMO-1', 'Évaluation']]);

test('signing uses Ed25519 over the exact CSV and identifies the raw public key', () => {
  const signed = `${csv}${signExport(csv, loadKey(encoded))}\r\n`;
  const fingerprint = publicKeyFingerprint(publicKey);
  assert.match(fingerprint, /^[a-f0-9]{16}$/);
  assert.deepEqual(verifyTrailer(signed, pem), { status: 'valid', fingerprint });
  assert.deepEqual(verifyTrailer(signed.replace('Évaluation', 'évaluation'), pem),
    { status: 'invalid', reason: 'SHA-256 mismatch' });
  const other = generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  assert.deepEqual(verifyTrailer(signed, other),
    { status: 'invalid', reason: 'Signature does not match the published ActPath key' });
  assert.equal(loadKey('garbage'), null);
});

test('the download adds a trailer without modifying the rows or exposing the private key', async (t) => {
  const name = 'ACTPATH_EVIDENCE_SIGNING_KEY';
  const previous = process.env[name];
  t.after(() => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  });
  const entries = new Map();
  setExportStore({ get: async (key) => entries.get(key), set: async (key, value) => entries.set(key, value) });
  for (const [key, status] of [[null, 'unsigned'], [encoded, 'valid']]) {
    if (key === null) delete process.env[name];
    else process.env[name] = key;
    const token = await stashExport(csv, 'export.csv');
    const result = await serveExport({ queryParameters: { t: [token] } });
    assert.equal(result.statusCode, 200);
    assert.equal(splitTrailer(result.body).csv, csv);
    assert.equal(verifyTrailer(result.body, pem).status, status);
    assert.doesNotMatch(result.body, /PRIVATE KEY/);
    assert.ok(!result.body.includes(encoded));
  }
});
