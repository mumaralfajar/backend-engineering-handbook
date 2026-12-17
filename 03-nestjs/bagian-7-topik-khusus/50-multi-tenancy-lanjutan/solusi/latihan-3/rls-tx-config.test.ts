import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function buildRlsSetConfig(tenantId: string, opts: { isLocal: boolean; bypassRls: boolean }): string {
  if (opts.bypassRls) throw new Error('ROLE_HAS_BYPASSRLS');
  if (!opts.isLocal) throw new Error('SET_CONFIG_MUST_BE_LOCAL');
  return `SELECT set_config('app.tenant_id', '${tenantId}', true);`;
}

describe('Latihan 3 — RLS Transaction Guard', () => {
  it('mewajibkan isLocal=true dan menolak role BYPASSRLS', () => {
    assert.throws(() => buildRlsSetConfig('t1', { isLocal: true, bypassRls: true }), /ROLE_HAS_BYPASSRLS/);
    assert.throws(() => buildRlsSetConfig('t1', { isLocal: false, bypassRls: false }), /SET_CONFIG_MUST_BE_LOCAL/);
    assert.equal(
      buildRlsSetConfig('t1', { isLocal: true, bypassRls: false }),
      "SELECT set_config('app.tenant_id', 't1', true);",
    );
  });
});
