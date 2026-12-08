// File: kode/src/session.js
import { createHash, randomBytes } from 'node:crypto';

// Yang disimpan server adalah hash dari session ID, bukan ID aslinya.
const fingerprint = (id) => createHash('sha256').update(id).digest('hex');

export function createSessionStore({
  now = Date.now,
  idleMs = 30 * 60 * 1000,
  absoluteMs = 8 * 60 * 60 * 1000,
} = {}) {
  const sessions = new Map(); // di production: Redis atau database

  return {
    create(userId) {
      const id = randomBytes(32).toString('base64url');
      sessions.set(fingerprint(id), { userId, createdAt: now(), lastSeenAt: now() });
      return id;
    },
    find(id) {
      const key = fingerprint(String(id));
      const session = sessions.get(key);
      if (!session) return null;
      const time = now();
      if (time - session.lastSeenAt >= idleMs || time - session.createdAt >= absoluteMs) {
        sessions.delete(key);
        return null;
      }
      session.lastSeenAt = time;
      return { userId: session.userId };
    },
    destroy(id) {
      sessions.delete(fingerprint(String(id)));
    },
  };
}

export function sessionCookie(id) {
  return `__Host-session=${id}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}
