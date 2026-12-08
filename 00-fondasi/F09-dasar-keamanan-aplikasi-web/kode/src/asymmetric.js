// File: kode/src/asymmetric.js
import {
  constants,
  generateKeyPairSync,
  privateDecrypt,
  publicEncrypt,
  sign,
  verify,
} from 'node:crypto';

// Encryption asimetris: siapa pun boleh mengunci, hanya pemilik private key yang bisa membuka.
export function createEncryptionKeys() {
  return generateKeyPairSync('rsa', { modulusLength: 3072 });
}

const oaep = (key) => ({ key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' });

export const sealFor = (publicKey, text) => publicEncrypt(oaep(publicKey), Buffer.from(text));
export const openWith = (privateKey, sealed) => privateDecrypt(oaep(privateKey), sealed).toString();

// Signature: hanya pemilik private key yang bisa menandatangani, siapa pun bisa memeriksa.
export function createSigningKeys() {
  return generateKeyPairSync('ed25519');
}

export const signText = (privateKey, text) => sign(null, Buffer.from(text), privateKey);
export const verifyText = (publicKey, text, signature) =>
  verify(null, Buffer.from(text), publicKey, signature);
