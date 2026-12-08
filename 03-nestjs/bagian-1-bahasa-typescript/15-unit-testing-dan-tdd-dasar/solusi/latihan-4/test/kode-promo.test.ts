import { describe, expect, it } from 'vitest';
import { apakahKodePromoAktif } from '../src/kode-promo.ts';

describe('Latihan 4 · coverage V8 apakahKodePromoAktif', () => {
  it('menerima kode promo resmi case-insensitive dan menolak kode lain', () => {
    expect(apakahKodePromoAktif(' melati10 ')).toBe(true);
    expect(apakahKodePromoAktif('SENJA20')).toBe(true);
    expect(apakahKodePromoAktif('PALSU')).toBe(false);
  });
});
