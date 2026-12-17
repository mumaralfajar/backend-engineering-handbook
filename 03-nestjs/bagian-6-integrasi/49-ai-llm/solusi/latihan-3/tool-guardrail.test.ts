import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function runTools(
  serverTenantId: string,
  tools: Array<{ name: string; modelTenantId?: string }>,
  confirmation?: string,
) {
  if (tools.length > 6) throw new Error('MAX_TOOLS_EXCEEDED');
  return tools.map((t) => {
    if (t.name === 'createBooking' && confirmation?.trim().toUpperCase() !== 'YA') {
      throw new Error('CONFIRMATION_REQUIRED');
    }
    return `${t.name}:${serverTenantId}`;
  });
}

describe('Latihan 3 — Tool Guardrail', () => {
  it('memaksa tenantId server, membatasi 6 tool call, dan meminta konfirmasi YA', () => {
    assert.throws(
      () => runTools('klinik-senja', [{ name: 'createBooking', modelTenantId: 'tenant-x' }]),
      /CONFIRMATION_REQUIRED/,
    );
    assert.deepEqual(
      runTools('klinik-senja', [{ name: 'createBooking', modelTenantId: 'tenant-x' }], 'YA'),
      ['createBooking:klinik-senja'],
    );
    assert.throws(
      () => runTools('klinik-senja', Array.from({ length: 7 }, () => ({ name: 'checkAvailability' }))),
      /MAX_TOOLS_EXCEEDED/,
    );
  });
});
