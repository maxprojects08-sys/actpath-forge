// The few functions of node:crypto that the app's server code uses while it checks a ticket. Fingerprints are real
// SHA-256, so they equal the ones the installed app makes for the same text. Signing needs the installed app.
const K = [];
const H0 = [];
for (let n = 2, found = 0; found < 64; n++) {
  let prime = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
  if (!prime) continue;
  if (found < 8) H0.push((Math.sqrt(n) * 2 ** 32) | 0);
  K.push((Math.cbrt(n) * 2 ** 32) | 0);
  found++;
}
const rotate = (x, by) => (x >>> by) | (x << (32 - by));

/** SHA-256 of bytes, as bytes (FIPS 180-4). */
export function sha256(message) {
  const length = (((message.length + 8) >> 6) + 1) << 6;
  const padded = new Uint8Array(length);
  padded.set(message);
  padded[message.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(length - 8, Math.floor(message.length / 2 ** 29));
  view.setUint32(length - 4, message.length << 3);
  const hash = [...H0];
  const w = new Int32Array(64);
  for (let offset = 0; offset < length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotate(w[i - 15], 7) ^ rotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotate(w[i - 2], 17) ^ rotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + t1) | 0, c, b, a, (t1 + t2) | 0];
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => { hash[i] = (hash[i] + value) | 0; });
  }
  const out = new Uint8Array(32);
  hash.forEach((value, i) => new DataView(out.buffer).setInt32(i * 4, value));
  return out;
}

const hex = (bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const bytesOf = (data) => (typeof data === 'string' ? new TextEncoder().encode(data) : data);

export function createHash(algorithm) {
  if (algorithm !== 'sha256') throw new Error(`The web page has no ${algorithm}.`);
  let message = new Uint8Array();
  const hash = {
    update(data) {
      const added = bytesOf(data);
      const joined = new Uint8Array(message.length + added.length);
      joined.set(message);
      joined.set(added, message.length);
      message = joined;
      return hash;
    },
    digest(encoding) {
      if (encoding !== 'hex') throw new Error(`The web page has no ${encoding} digest.`);
      return hex(sha256(message));
    },
  };
  return hash;
}

export const randomUUID = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return hex(bytes).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
};

const unavailable = () => { throw new Error('This needs the installed app.'); };
export { unavailable as createPrivateKey, unavailable as createPublicKey, unavailable as randomBytes, unavailable as sign, unavailable as verify };
