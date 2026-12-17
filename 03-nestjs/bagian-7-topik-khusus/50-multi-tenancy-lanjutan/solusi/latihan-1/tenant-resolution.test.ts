import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function resolveSafeTenant(headerSlug?: string, host?: string, jwtTenant?: string): string {
  const hostSlug = host?.endsWith('.antrerapi.test') ? host.replace('.antrerapi.test', '') : undefined;
  const target = headerSlug ?? hostSlug;
  if (!target) throw new Error('TENANT_MISSING');
  if (jwtTenant && jwtTenant !== target) throw new Error('TENANT_SPOOF_DETECTED');
  return target;
}

describe('Latihan 1 — Tenant Resolution Anti-Spoofing', () => {
  it('menerima tenant yang konsisten dan menolak spoofing lintas tenant', () => {
    assert.equal(resolveSafeTenant(undefined, 'salon-melati.antrerapi.test', 'salon-melati'), 'salon-melati');
    assert.throws(() => resolveSafeTenant('salon-melati', undefined, 'klinik-senja'), /TENANT_SPOOF_DETECTED/);
  });
});
