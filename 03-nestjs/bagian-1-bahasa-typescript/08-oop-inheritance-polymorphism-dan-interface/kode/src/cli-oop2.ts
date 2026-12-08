// File: src/cli-oop2.ts
import {
  DiskonPersenTetap,
  formatRupiahDariSen,
  KalkulatorTagihan,
  LayananSalon,
  LayananStudioBeraudit,
  promoAkhirPekan,
  type LayananDasar,
  type PencatatLog,
} from './polimorfisme-layanan.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — OOP 2 TypeScript ===');

// 1. Polymorphism + Mixin extends
const studioAudit = new LayananStudioBeraudit('SNJ-REKAM', 200_000_00);
const daftar: readonly LayananDasar[] = [
  new LayananSalon('MLT-SPA', 150_000_00, 35_000_00),
  studioAudit,
];
for (const item of daftar) {
  console.log(`Polimorfik ${item.ringkas(3)}`);
}
console.log(`Mixin audit=${studioAudit.formatAudit(studioAudit.kode)}`);

// 2. Structural typing (duck typing) vs implements class + Composition
const catatan: string[] = [];
const logMemori: PencatatLog = {
  catat(pesan: string) {
    catatan.push(pesan);
  },
};

const tagihanDuck = new KalkulatorTagihan(promoAkhirPekan, logMemori);
const hasilPromoDuck = tagihanDuck.hitungFinalSen(daftar[0], 2);

const tagihanKelas = new KalkulatorTagihan(new DiskonPersenTetap('Member-10%', 10), logMemori);
const hasilMember = tagihanKelas.hitungFinalSen(studioAudit, 3);

console.log(
  `Structural duck=${formatRupiahDariSen(hasilPromoDuck)} | Implements class=${formatRupiahDariSen(hasilMember)} | Log=${catatan.join(' ; ')}`,
);
