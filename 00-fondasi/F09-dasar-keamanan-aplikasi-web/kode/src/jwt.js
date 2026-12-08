// File: kode/src/jwt.js
// HANYA UNTUK BELAJAR. Di aplikasi nyata, pakai library atau fitur bawaan framework.
import { createHmac, timingSafeEqual } from 'node:crypto';

export class JwtError extends Error {}

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
const hmac = (data, secret) => createHmac('sha256', secret).update(data).digest('base64url');
const nowInSeconds = () => Math.floor(Date.now() / 1000);

function assertStrongSecret(secret) {
  // HS256 mensyaratkan key minimal 256 bit (RFC 7518 bagian 3.2).
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new JwtError('secret terlalu pendek (minimal 32 byte)');
  }
}

export function signJwt(claims, secret, { expiresInSeconds = 900, now = nowInSeconds() } = {}) {
  assertStrongSecret(secret);
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ ...claims, iat: now, exp: now + expiresInSeconds });
  return `${header}.${payload}.${hmac(`${header}.${payload}`, secret)}`;
}

export function verifyJwt(token, secret, { issuer, audience, now = nowInSeconds() }) {
  assertStrongSecret(secret);
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new JwtError('format token salah');
  const [header, payload, signature] = parts;

  // 1. Algoritma ditentukan oleh server, bukan oleh isi token.
  let alg;
  try {
    alg = decode(header).alg;
  } catch {
    throw new JwtError('header tidak bisa dibaca');
  }
  if (alg !== 'HS256') throw new JwtError('algoritma tidak diizinkan');

  // 2. Signature diperiksa sebelum payload dipercaya.
  const expected = Buffer.from(hmac(`${header}.${payload}`, secret));
  const received = Buffer.from(signature);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new JwtError('signature tidak valid');
  }

  // 3. Baru klaim di payload diperiksa.
  const claims = decode(payload);
  if (typeof claims.exp !== 'number' || now >= claims.exp) throw new JwtError('token kedaluwarsa');
  if (claims.iss !== issuer) throw new JwtError('issuer tidak cocok');
  if (claims.aud !== audience) throw new JwtError('audience tidak cocok');
  return claims;
}
