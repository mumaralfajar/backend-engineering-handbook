import { describe, expect, it } from 'vitest';
import { hitungDiskonMemberSen } from '../src/diskon-salon.ts';

describe('Latihan 1 · hitungDiskonMemberSen', () => {
  it.each([
    { subtotalSen: 80_000_00, member: true, harapanSen: 80_000_00 },
    { subtotalSen: 100_000_00, member: true, harapanSen: 85_000_00 },
    { subtotalSen: 200_000_00, member: false, harapanSen: 200_000_00 },
  ])('menghitung tarif $harapanSen sen untuk member=$member', ({ subtotalSen, member, harapanSen }) => {
    expect(hitungDiskonMemberSen(subtotalSen, member)).toBe(harapanSen);
  });

  it('menolak subtotal negatif', () => {
    expect(() => hitungDiskonMemberSen(-10, true)).toThrow(RangeError);
  });
});
