import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword } from '../../../kode/src/password.js';
import { createLoginGuard } from '../src/login-guard.js';

async function setup() {
  const clock = { time: 0 };
  const events = [];
  const users = new Map([
    ['sari@example.com', { id: 'u1', passwordHash: await hashPassword('benar-sekali') }],
  ]);
  const login = await createLoginGuard({
    users,
    log: (event) => events.push(event),
    now: () => clock.time,
    maxAttempts: 3,
    windowMs: 1000,
  });
  return { login, events, clock };
}

test('email tidak dikenal dan password salah dijawab sama', async () => {
  const { login } = await setup();
  assert.deepEqual(await login('tidak-ada@example.com', 'x'), await login('sari@example.com', 'x'));
});

test('setelah batas tercapai, password benar pun ditolak sampai jendela waktu lewat', async () => {
  const { login, clock } = await setup();
  for (let i = 0; i < 3; i += 1) await login('sari@example.com', 'salah');
  assert.equal((await login('sari@example.com', 'benar-sekali')).ok, false);
  clock.time = 1000;
  assert.equal((await login('sari@example.com', 'benar-sekali')).ok, true);
});

test('request paralel tidak melewati batas', async () => {
  const { login, events } = await setup();
  await Promise.all(Array.from({ length: 10 }, () => login('sari@example.com', 'salah')));
  assert.equal(events.filter((e) => e.event === 'login_failed').length, 3);
  assert.equal(events.filter((e) => e.event === 'login_throttled').length, 7);
});

test('log tidak memuat password', async () => {
  const { login, events } = await setup();
  await login('sari@example.com', 'salah-rahasia');
  await login('sari@example.com', 'benar-sekali');
  assert.doesNotMatch(JSON.stringify(events), /salah-rahasia|benar-sekali/);
});
