import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

class StranglerRouter {
  private readonly enabledTenants: Set<string>;
  private killSwitch: boolean;

  constructor(enabledTenants: Set<string>, killSwitch = false) {
    this.enabledTenants = enabledTenants;
    this.killSwitch = killSwitch;
  }

  setKillSwitch(on: boolean) {
    this.killSwitch = on;
  }

  resolve(tenantSlug: string): 'nestjs' | 'express-legacy' {
    if (this.killSwitch) return 'express-legacy';
    return this.enabledTenants.has(tenantSlug) ? 'nestjs' : 'express-legacy';
  }
}

describe('Latihan 2 — Strangler Router', () => {
  it('merutekan tenant aktif ke nestjs dan kembali ke legacy saat kill switch aktif', () => {
    const router = new StranglerRouter(new Set(['salon-melati']));
    assert.equal(router.resolve('salon-melati'), 'nestjs');
    assert.equal(router.resolve('kumis-rapi'), 'express-legacy');

    router.setKillSwitch(true);
    assert.equal(router.resolve('salon-melati'), 'express-legacy');
  });
});
