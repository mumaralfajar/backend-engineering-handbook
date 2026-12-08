// File: test/polimorfisme-layanan.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DiskonPersenTetap,
  KalkulatorTagihan,
  LayananSalon,
  LayananStudio,
  LayananStudioBeraudit,
  promoAkhirPekan,
} from '../src/polimorfisme-layanan.ts';

describe('polimorfisme-layanan Modul 08', () => {
  it('abstract class dan overriding menghitung tarif masing-masing cabang', () => {
    const salon = new LayananSalon('MLT-01', 100_000_00, 20_000_00);
    const studio = new LayananStudio('SNJ-01', 200_000_00);
    assert.equal(salon.hitungTarifSen(2), 220_000_00);
    assert.equal(studio.hitungTarifSen(3), 540_000_00);
  });

  it('mixin menambahkan method audit sambil menjaga perilaku base class', () => {
    const s = new LayananStudioBeraudit('SNJ-MIX', 100_000_00);
    assert.equal(s.hitungTarifSen(2), 200_000_00);
    assert.equal(s.formatAudit('OK'), '[AUDIT:v1] OK');
  });

  it('structural typing menerima plain object literal dan class implements seragam', () => {
    const logs: string[] = [];
    const logger = { catat: (m: string) => logs.push(m) };
    const salon = new LayananSalon('MLT-02', 200_000_00, 0);

    const kDuck = new KalkulatorTagihan(promoAkhirPekan, logger);
    assert.equal(kDuck.hitungFinalSen(salon, 2), 350_000_00);

    const kClass = new KalkulatorTagihan(new DiskonPersenTetap('Diskon10', 10), logger);
    assert.equal(kClass.hitungFinalSen(salon, 2), 360_000_00);
    assert.equal(logs.length, 2);
  });
});
