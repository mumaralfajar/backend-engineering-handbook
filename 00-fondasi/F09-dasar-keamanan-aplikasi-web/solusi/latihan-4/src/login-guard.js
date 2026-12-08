// File: solusi/latihan-4/src/login-guard.js
import { hashPassword, verifyPassword } from '../../../kode/src/password.js';

const FAILED = { ok: false, message: 'email atau password salah' };

export async function createLoginGuard({
  users, // Map email -> { id, passwordHash }
  log,
  now = Date.now,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000,
}) {
  // Dipakai bila email tidak terdaftar, agar waktu responsnya tetap mirip.
  const dummyHash = await hashPassword('password-pengisi');
  const attempts = new Map(); // di production: Redis, dibagi semua instance

  return async function login(email, password) {
    const key = email.trim().toLowerCase();
    let entry = attempts.get(key);
    if (!entry || now() - entry.startedAt >= windowMs) {
      entry = { count: 0, startedAt: now() };
      attempts.set(key, entry);
    }
    if (entry.count >= maxAttempts) {
      log({ event: 'login_throttled', email: key });
      return FAILED;
    }
    // Dihitung SEBELUM await, supaya request paralel tidak lolos bersamaan.
    entry.count += 1;

    const user = users.get(key);
    const matches = await verifyPassword(password, user?.passwordHash ?? dummyHash);
    if (!user || !matches) {
      log({ event: 'login_failed', email: key });
      return FAILED;
    }
    attempts.delete(key);
    log({ event: 'login_succeeded', userId: user.id });
    return { ok: true, userId: user.id };
  };
}
