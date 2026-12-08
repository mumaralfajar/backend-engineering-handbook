// File: kode/src/demo.js
import { createHash, randomBytes } from 'node:crypto';
import { decrypt, encrypt } from './aes-gcm.js';
import { signMessage, verifyMessage } from './hmac.js';
import { JwtError, signJwt, verifyJwt } from './jwt.js';
import { hashPassword, verifyPassword } from './password.js';
import { createDemoDatabase, findByEmail, findByEmailUnsafe } from './user-search.js';

console.log('--- Encoding, hashing, encryption ---');
const text = 'saldo=150000';
const base64 = Buffer.from(text).toString('base64');
console.log('base64        :', base64);
console.log('decode        :', Buffer.from(base64, 'base64').toString());
console.log('sha256        :', createHash('sha256').update(text).digest('hex'));
const key = randomBytes(32);
const sealed = encrypt(text, key);
console.log('aes-256-gcm   :', sealed);
console.log('decrypt       :', decrypt(sealed, key));

console.log('\n--- Password hashing ---');
const first = await hashPassword('kopi-susu-gula-aren');
const second = await hashPassword('kopi-susu-gula-aren');
console.log(first);
console.log(second);
console.log('password benar:', await verifyPassword('kopi-susu-gula-aren', first));
console.log('password salah:', await verifyPassword('teh-manis', first));

console.log('\n--- HMAC ---');
const secret = randomBytes(32).toString('base64url');
const body = '{"orderId":"ORD-001","amount":150000}';
const signature = signMessage(body, secret);
console.log('asli          :', verifyMessage(body, signature, secret));
console.log('diubah        :', verifyMessage(body.replace('150000', '1'), signature, secret));

console.log('\n--- JWT ---');
const expected = { issuer: 'https://auth.example.com', audience: 'toko-api' };
const token = signJwt({ sub: 'user-17', role: 'customer', iss: expected.issuer, aud: expected.audience }, secret);
const [header, payload, tokenSignature] = token.split('.');
console.log('payload       :', Buffer.from(payload, 'base64url').toString());
console.log('sub terverifikasi:', verifyJwt(token, secret, expected).sub);
const forged = Buffer.from(
  Buffer.from(payload, 'base64url').toString().replace('customer', 'admin'),
).toString('base64url');
try {
  verifyJwt(`${header}.${forged}.${tokenSignature}`, secret, expected);
} catch (error) {
  if (!(error instanceof JwtError)) throw error;
  console.log('token diubah  :', error.message);
}

console.log('\n--- SQL injection (database di memory) ---');
const db = createDemoDatabase();
const input = "' OR '1'='1";
console.log('gabung string :', findByEmailUnsafe(db, input).length, 'baris');
console.log('parameter     :', findByEmail(db, input).length, 'baris');
