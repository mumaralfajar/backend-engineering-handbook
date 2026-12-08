// File: kode/src/aes-gcm.js
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const OPTIONS = { authTagLength: 16 };

export function encrypt(plaintext, key, context = '') {
  const iv = randomBytes(12); // wajib baru setiap kali encrypt dengan key yang sama
  const cipher = createCipheriv(ALGORITHM, key, iv, OPTIONS);
  cipher.setAAD(Buffer.from(context)); // ikut diautentikasi, tidak di-encrypt
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
}

export function decrypt(sealed, key, context = '') {
  const [iv, tag, ciphertext] = sealed.split('.').map((part) => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv(ALGORITHM, key, iv, OPTIONS);
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(tag);
  // final() melempar error bila ciphertext, tag, key, atau context tidak cocok.
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
