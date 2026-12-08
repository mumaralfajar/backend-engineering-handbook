import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BearerAuth, EventDispatcher } from '../src/auth-observer.ts';

describe('Latihan 3 · Auth Strategy & Observer', () => {
  it('memverifikasi bearer token lalu menerbitkan event observer', () => {
    const auth = new BearerAuth();
    const bus = new EventDispatcher();
    const log: string[] = [];
    bus.tambah((ev) => log.push(ev));

    assert.equal(auth.verifikasi('BEARER-OK'), true);
    bus.kirim('LOGIN_SUKSES');
    assert.deepEqual(log, ['LOGIN_SUKSES']);
  });
});
