// File: kode/src/password.js
import * as crypto from 'node:crypto';
import { promisify } from 'node:util';

// Parameter minimum dari OWASP Password Storage Cheat Sheet.
export const ARGON2 = { memory: 19456, passes: 2, parallelism: 1 };
export const SCRYPT = { ln: 17, r: 8, p: 1 };

const KEY_LENGTH = 32;
const scryptAsync = promisify(crypto.scrypt);
// crypto.argon2 baru ada sejak Node.js 24.7.
const argon2Async = crypto.argon2 ? promisify(crypto.argon2) : null;

export const preferredAlgorithm = argon2Async ? 'argon2id' : 'scrypt';

function deriveArgon2(password, salt, { memory, passes, parallelism }) {
  return argon2Async('argon2id', {
    message: password,
    nonce: salt,
    memory,
    passes,
    parallelism,
    tagLength: KEY_LENGTH,
  });
}

function deriveScrypt(password, salt, { ln, r, p }) {
  const N = 2 ** ln;
  // Batas memori bawaan Node.js (32 MiB) terlalu kecil untuk N = 2^17.
  return scryptAsync(password, salt, KEY_LENGTH, { N, r, p, maxmem: 256 * N * r });
}

export async function hashPassword(password, algorithm = preferredAlgorithm) {
  const salt = crypto.randomBytes(16); // salt baru untuk setiap password
  let params;
  let hash;
  if (algorithm === 'argon2id') {
    params = `m=${ARGON2.memory},t=${ARGON2.passes},p=${ARGON2.parallelism}`;
    hash = await deriveArgon2(password, salt, ARGON2);
  } else if (algorithm === 'scrypt') {
    params = `ln=${SCRYPT.ln},r=${SCRYPT.r},p=${SCRYPT.p}`;
    hash = await deriveScrypt(password, salt, SCRYPT);
  } else {
    throw new Error(`Algoritma tidak dikenal: ${algorithm}`);
  }
  return `$${algorithm}$${params}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export function parseHash(stored) {
  const [empty, algorithm, rawParams, salt, hash, ...rest] = String(stored).split('$');
  if (empty !== '' || !hash || rest.length > 0) return null;
  const params = Object.fromEntries(
    rawParams.split(',').map((pair) => {
      const [key, value] = pair.split('=');
      return [key, Number(value)];
    }),
  );
  return {
    algorithm,
    params,
    salt: Buffer.from(salt, 'base64url'),
    hash: Buffer.from(hash, 'base64url'),
  };
}

export async function verifyPassword(password, stored) {
  const parsed = parseHash(stored);
  if (!parsed || parsed.hash.length !== KEY_LENGTH) return false;
  const { algorithm, params, salt, hash } = parsed;
  let candidate;
  if (algorithm === 'argon2id' && argon2Async) {
    const { m: memory, t: passes, p: parallelism } = params;
    candidate = await deriveArgon2(password, salt, { memory, passes, parallelism });
  } else if (algorithm === 'scrypt') {
    candidate = await deriveScrypt(password, salt, params);
  } else {
    return false;
  }
  // Perbandingan waktu konstan, bukan ===.
  return crypto.timingSafeEqual(candidate, hash);
}
