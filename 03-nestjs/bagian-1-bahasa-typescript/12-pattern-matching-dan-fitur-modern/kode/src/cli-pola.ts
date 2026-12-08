// File: src/cli-pola.ts
import {
  adalahEventBooking,
  assertNominalPositif,
  formatRingkasanEvent,
  KONFIG_TENANT,
  type EventPlatform,
  type NamaEventDomain,
} from './pola-modern.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Pattern Matching & TS 7 ===');

// 1. satisfies mempertahankan tipe literal spesifik ('WA' bukan 'WA' | 'EMAIL', 6 bukan number)
const jalurMelati: 'WA' = KONFIG_TENANT['salon-melati-rekaan'].jalurNotif;
const slotMelati: 6 = KONFIG_TENANT['salon-melati-rekaan'].maksSlotPerJam;
console.log(`SatisfiesLiteral: jalur=${jalurMelati} | maksSlot=${slotMelati}`);

// 2. Assertion function menyempitkan 'unknown' menjadi 'number' untuk baris berikutnya
const masukanMentah: unknown = 175_000;
assertNominalPositif(masukanMentah);
const kelipatan: number = masukanMentah + 25_000; // compiler tahu masukanMentah sudah number!

// 3. Template literal type + type guard 'is' + switch exhaustive 'never'
const kunciEvent: NamaEventDomain = 'salon-melati-rekaan:BOOKING_BARU';
const payloadLuar: unknown = {
  tipe: 'SLOT_DIPESAN',
  eventKey: kunciEvent,
  nilaiSen: kelipatan,
} satisfies EventPlatform;

if (adalahEventBooking(payloadLuar)) {
  console.log(`UnionExhaustive=${formatRingkasanEvent(payloadLuar)}`);
}
