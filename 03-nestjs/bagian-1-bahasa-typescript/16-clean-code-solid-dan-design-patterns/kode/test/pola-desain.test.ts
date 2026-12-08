// File: test/pola-desain.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AdaptorSmsGateway,
  BuilderBooking,
  BusEventReservasi,
  CheckoutStudioTemplate,
  FasadReservasi,
  GatewaySmsLama,
  buatStrategiAuth,
  denganAuditLog,
  diskonPaketDuo,
  diskonStandar,
  jalankanPipeline,
} from '../src/pola-desain.ts';

describe('Modul 16 · Clean Code, SOLID & Design Patterns', () => {
  it('membangun booking valid via Builder dan menolak subtotal nol', () => {
    const b = new BuilderBooking()
      .denganKode('SMR-01')
      .untukMerek('salon-melati-rekaan')
      .denganSubtotalSen(100_000_00)
      .build();
    assert.equal(b.kode, 'SMR-01');
    assert.throws(() => new BuilderBooking().denganKode('X').denganSubtotalSen(0).build(), RangeError);
  });

  it('menghubungkan Facade, Adapter, Decorator, Strategy, dan Observer', () => {
    const logs: string[] = [];
    const events: string[] = [];
    const bus = new BusEventReservasi();
    bus.berlangganan((kode, total) => events.push(`${kode}:${total}`));

    const fasad = new FasadReservasi(
      denganAuditLog(new AdaptorSmsGateway(new GatewaySmsLama()), logs),
      bus,
    );
    const b = new BuilderBooking().denganKode('SSR-10').denganSubtotalSen(200_000_00).build();
    const res = fasad.selesaikan(b, diskonPaketDuo);

    assert.equal(res.totalSen, 170_000_00);
    assert.equal(diskonStandar.hitungDiskonSen(200_000_00), 0);
    assert.equal(logs[0], 'LOG:SMS[SSR-10]:TOTAL=17000000');
    assert.equal(events[0], 'SSR-10:17000000');
  });

  it('menjalankan Template Method, Strategy Auth, dan Chain of Responsibility', () => {
    assert.equal(
      new CheckoutStudioTemplate().jalankan('SSR-5'),
      'MULAI -> KUNCI_SLOT(SSR-5) -> SELESAI',
    );
    const jwt = buatStrategiAuth('jwt');
    const apiKey = buatStrategiAuth('api-key');
    assert.equal(apiKey.validasiKredensial('KEY-VALID-1'), true);
    const hasil = jalankanPipeline(
      [(ctx, next) => (jwt.validasiKredensial(ctx.token) ? next() : '401')],
      { token: 'BURUK', merek: 'salon-melati-rekaan' },
      () => '200',
    );
    assert.equal(hasil, '401');
  });
});
