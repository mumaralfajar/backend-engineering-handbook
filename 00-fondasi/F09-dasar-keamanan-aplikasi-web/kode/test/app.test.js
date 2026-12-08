import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canViewInvoice } from '../src/access.js';
import { requireSecret } from '../src/config.js';
import { createSessionStore, sessionCookie } from '../src/session.js';
import { createDemoDatabase, findByEmail, findByEmailUnsafe, listUsers } from '../src/user-search.js';

test('query gabung string bisa disusupi, query berparameter tidak', () => {
  const db = createDemoDatabase();
  const input = "' OR '1'='1";
  assert.equal(findByEmailUnsafe(db, input).length, 3);
  assert.equal(findByEmail(db, input).length, 0);
  assert.equal(findByEmail(db, 'sari@example.com').length, 1);
});

test('kolom sort hanya dari allowlist', () => {
  const db = createDemoDatabase();
  assert.equal(listUsers(db, 'email')[0].email, 'admin@example.com');
  assert.throws(() => listUsers(db, 'email; DROP TABLE users'), /tidak diizinkan/);
});

test('invoice hanya untuk pemilik atau finance di tenant yang sama', () => {
  const invoice = { id: 'INV-1', tenantId: 't1', ownerId: 'u1' };
  assert.equal(canViewInvoice({ id: 'u1', tenantId: 't1', role: 'customer' }, invoice), true);
  assert.equal(canViewInvoice({ id: 'u2', tenantId: 't1', role: 'customer' }, invoice), false);
  assert.equal(canViewInvoice({ id: 'u3', tenantId: 't1', role: 'finance' }, invoice), true);
  assert.equal(canViewInvoice({ id: 'u3', tenantId: 't2', role: 'finance' }, invoice), false);
  assert.equal(canViewInvoice(null, invoice), false);
});

test('session berakhir karena idle, batas absolut, atau logout', () => {
  let time = 0;
  const store = createSessionStore({ now: () => time, idleMs: 10, absoluteMs: 25 });

  const idle = store.create('u1');
  time = 10;
  assert.equal(store.find(idle), null);

  const active = store.create('u1');
  for (time = 15; time < 35; time += 5) assert.deepEqual(store.find(active), { userId: 'u1' });
  time = 35;
  assert.equal(store.find(active), null);

  const loggedOut = store.create('u1');
  store.destroy(loggedOut);
  assert.equal(store.find(loggedOut), null);
});

test('cookie session memakai atribut pengaman', () => {
  assert.match(sessionCookie('abc'), /^__Host-session=abc; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
});

test('secret kosong, placeholder, atau pendek ditolak', () => {
  for (const value of [undefined, '', 'ganti-dengan-secret-anda', 'pendek']) {
    assert.throws(() => requireSecret({ JWT_SECRET: value }, 'JWT_SECRET'), /wajib diisi/);
  }
  assert.equal(requireSecret({ JWT_SECRET: 'x'.repeat(32) }, 'JWT_SECRET').length, 32);
});
