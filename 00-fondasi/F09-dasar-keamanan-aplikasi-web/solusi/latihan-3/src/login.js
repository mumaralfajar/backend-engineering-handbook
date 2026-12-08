// File: solusi/latihan-3/src/login.js
import {
  ARGON2,
  SCRYPT,
  hashPassword,
  parseHash,
  preferredAlgorithm,
  verifyPassword,
} from '../../../kode/src/password.js';

const TARGET = {
  argon2id: { m: ARGON2.memory, t: ARGON2.passes, p: ARGON2.parallelism },
  scrypt: SCRYPT,
};

export function needsRehash(stored) {
  const parsed = parseHash(stored);
  if (!parsed || parsed.algorithm !== preferredAlgorithm) return true;
  return Object.entries(TARGET[preferredAlgorithm]).some(([name, value]) => !(parsed.params[name] >= value));
}

export async function login(user, password) {
  if (!(await verifyPassword(password, user.passwordHash))) return false;
  // Hanya saat login kita memegang password asli, jadi di sinilah hash diperbarui.
  if (needsRehash(user.passwordHash)) user.passwordHash = await hashPassword(password);
  return true;
}
