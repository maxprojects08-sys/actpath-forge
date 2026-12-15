import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const path = new URL('../verify/actpath-evidence-public-key.pem', import.meta.url);
writeFileSync(path, publicKey.export({ type: 'spki', format: 'pem' }), { flag: 'wx' });
const encoded = Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64');
console.log(`forge variables set --encrypt -e production ACTPATH_EVIDENCE_SIGNING_KEY ${encoded}`);
