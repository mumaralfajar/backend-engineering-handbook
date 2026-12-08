// File: src/cli-oop.ts
import {
  AkunDepositLayanan,
  buatRingkasanTanpaClass,
  formatRupiahDariSen,
} from './model-booking.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — OOP 1 TypeScript ===');

const akun = AkunDepositLayanan.buatStandar('dep-mlt-01', 'salon-melati-rekaan');
akun.topUp(150_000_00);
const gagalOver = akun.cobaPotongTagihan(400_000_00);
const potongSah = akun.cobaPotongTagihan(125_000_00);
akun.label = 'Member VIP';

console.log(
  `Akun=${akun.kode} label='${akun.label}' saldo=${formatRupiahDariSen(akun.saldoSen)} | over=${gagalOver}, sah=${potongSah}`,
);

// Buktikan 'private' TS ada di Object.keys(obj) saat runtime, sedangkan '#saldoSen' tidak ada!
const propertiTerlihat = Object.keys(akun);
console.log(
  `Object.keys: memuat labelCompileTime=${propertiTerlihat.includes('labelCompileTime')}, memuat #saldoSen=${propertiTerlihat.includes('#saldoSen')}`,
);
console.log(`Static totalAkun=${AkunDepositLayanan.jumlahAkunDibuat}`);

const dtoPolos = buatRingkasanTanpaClass('BK-SNJ-01', 'studio-senja-rekaan', 500_000_00, 50_000_00);
console.log(`Object literal DTO=${dtoPolos.kodeBooking} (${dtoPolos.tenant}): ${formatRupiahDariSen(dtoPolos.totalSen)}`);
