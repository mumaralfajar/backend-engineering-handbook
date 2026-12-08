// File: test/kalkulator-poin.test.ts
import { describe, expect, it } from 'vitest';
import { hitungPoinLayanan } from '../src/kalkulator-poin.ts';

describe('hitungPoinLayanan (TDD red-green-refactor)', () => {
  it.each([
    { totalSen: 0, vip: false, harapan: 0 },
    { totalSen: 55_000_00, vip: false, harapan: 5 },
    { totalSen: 55_000_00, vip: true, harapan: 10 },
  ])('menghitung $harapan poin untuk $totalSen sen (vip=$vip)', ({ totalSen, vip, harapan }) => {
    expect(hitungPoinLayanan(totalSen, vip)).toBe(harapan);
  });

  it('menolak nilai negatif', () => {
    expect(() => hitungPoinLayanan(-100, false)).toThrow(RangeError);
  });
});
