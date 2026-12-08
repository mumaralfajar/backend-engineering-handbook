// File: src/cli-pola.ts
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
  jalankanPipeline,
} from './pola-desain.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Clean Code, SOLID & Design Patterns ===');

const booking = new BuilderBooking()
  .denganKode('SSR-88')
  .untukMerek('studio-senja-rekaan')
  .denganSubtotalSen(400_000_00)
  .denganCatatan('Paket Potret')
  .build();

const logAudit: string[] = [];
const notifDekorasi = denganAuditLog(new AdaptorSmsGateway(new GatewaySmsLama()), logAudit);

const eventRekaman: string[] = [];
const bus = new BusEventReservasi();
bus.berlangganan((kode, totalSen) => {
  eventRekaman.push(`OBSERVER:${kode}:${totalSen}`);
});

const fasad = new FasadReservasi(notifDekorasi, bus);
const hasil = fasad.selesaikan(booking, diskonPaketDuo);

const auth = buatStrategiAuth('jwt');
const statusPipeline = jalankanPipeline(
  [
    (ctx, next) => (auth.validasiKredensial(ctx.token) ? next() : '401_UNAUTHORIZED'),
    (ctx, next) => `TENANT[${ctx.merek}]->${next()}`,
  ],
  { token: 'JWT-MELATI-01', merek: booking.merek },
  () => '200_OK',
);

const tpl = new CheckoutStudioTemplate();
console.log(`Facade+Builder+Strategy | totalSen=${hasil.totalSen} | bukti=${hasil.buktiKirim}`);
console.log(`Decorator=${logAudit[0]} | Observer=${eventRekaman[0]}`);
console.log(`TemplateMethod=${tpl.jalankan(booking.kode)} | AuthChain=${statusPipeline}`);
