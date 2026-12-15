import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';

export const UNSIGNED_TRAILER = '# actpath-signature none (no signing key configured)';
const TRAILER = /^# actpath-signature v1 alg=Ed25519 key=([a-f0-9]{16}) sha256=([a-f0-9]{64}) sig=([A-Za-z0-9+/]{86}==)$/;
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

export function loadKey(encoded = process.env.ACTPATH_EVIDENCE_SIGNING_KEY) {
  if (!encoded) return null;
  try {
    const pem = Buffer.from(encoded, 'base64').toString('utf8');
    if (!pem.trimStart().startsWith('-----BEGIN PRIVATE KEY-----')) return null;
    const key = createPrivateKey(pem);
    return key.asymmetricKeyType === 'ed25519' ? key : null;
  } catch {
    return null;
  }
}

export function publicKeyFingerprint(key) {
  const publicKey = key?.type === 'public' ? key : createPublicKey(key);
  if (publicKey.asymmetricKeyType !== 'ed25519') throw new Error('Expected an Ed25519 public key.');
  const raw = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url');
  return sha256(raw).slice(0, 16);
}

export function signExport(csvText, key) {
  const bytes = Buffer.from(csvText, 'utf8');
  const fingerprint = publicKeyFingerprint(key);
  const signature = sign(null, bytes, key).toString('base64');
  return `# actpath-signature v1 alg=Ed25519 key=${fingerprint} sha256=${sha256(bytes)} sig=${signature}`;
}

export function splitTrailer(text) {
  const last = /(?:^|(?<=\n))(# actpath-signature[^\r\n]*)(?:\r?\n)?$/.exec(text);
  return last ? { csv: text.slice(0, last.index), trailer: last[1] } : { csv: text, trailer: null };
}

export function verifyTrailer(text, publicKeyPem) {
  const { csv, trailer } = splitTrailer(text);
  if (!trailer || trailer === UNSIGNED_TRAILER) return { status: 'unsigned' };
  const match = TRAILER.exec(trailer);
  if (!match) return { status: 'invalid', reason: 'Malformed signature trailer' };
  const [, fingerprint, digest, signature] = match;
  if (sha256(csv) !== digest) return { status: 'invalid', reason: 'SHA-256 mismatch' };
  try {
    if (!publicKeyPem?.trimStart().startsWith('-----BEGIN PUBLIC KEY-----')) throw new Error('PEM required');
    const key = createPublicKey(publicKeyPem);
    if (publicKeyFingerprint(key) !== fingerprint || !verify(null, Buffer.from(csv), key, Buffer.from(signature, 'base64'))) {
      return { status: 'invalid', reason: 'Signature does not match the published ActPath key' };
    }
    return { status: 'valid', fingerprint };
  } catch {
    return { status: 'invalid', reason: 'An Ed25519 public key is required' };
  }
}
