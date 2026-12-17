import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function diffLegacyContract(
  legacy: Record<string, unknown>,
  candidate: Record<string, unknown>,
): string[] {
  const keys = new Set([...Object.keys(legacy), ...Object.keys(candidate)]);
  const mismatches: string[] = [];
  for (const key of keys) {
    if (legacy[key] !== candidate[key]) mismatches.push(key);
  }
  return mismatches;
}

describe('Latihan 3 — Legacy Contract Parity', () => {
  it('mendeteksi field yang berbeda atau hilang pada shadow response', () => {
    const legacy = { kode_booking: 'B1', nominal_rp: 'Rp 85.000', kode_status: 1 };
    const identical = { kode_booking: 'B1', nominal_rp: 'Rp 85.000', kode_status: 1 };
    const drifted = { kode_booking: 'B1', nominal_rp: '85000', kode_status: 1 };

    assert.deepEqual(diffLegacyContract(legacy, identical), []);
    assert.deepEqual(diffLegacyContract(legacy, drifted), ['nominal_rp']);
  });
});
