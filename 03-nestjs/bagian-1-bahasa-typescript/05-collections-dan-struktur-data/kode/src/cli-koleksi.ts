// File: src/cli-koleksi.ts
import {
  analisisSetLayanan,
  bandingkanBigOBooking,
  cekPrioritasBooking,
  formatRupiahDariSen,
  hitungRingkasanStatus,
  JAM_BUKA_STANDAR,
  LABEL_STATUS,
  tandaiPrioritasBooking,
  ujiJebakanObjectVsMap,
  urutkanTarifTanpaMutasi,
  type EntriBooking,
  type SlotLayananTuple,
} from './koleksi-booking.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Collections TS ===');

// 1. Array non-mutating toSorted()
const tarifMentah = [350_000_00, 120_000_00, 90_000_00];
const tarifTerurut = urutkanTarifTanpaMutasi(tarifMentah);
console.log(
  `Tarif asli awal=${formatRupiahDariSen(tarifMentah[0])}, terurut[0]=${formatRupiahDariSen(tarifTerurut[0])}`,
);

// 2. Tuple layanan & jam buka as const
const slotUtama: SlotLayananTuple = ['CREAMBATH-VIP', 275_000_00, 90];
const [kodeSlot, tarifSlotSen, durasiMenit] = slotUtama;
console.log(
  `Tuple slot=${kodeSlot} (${durasiMenit} mnt, ${formatRupiahDariSen(tarifSlotSen)}) | Jam buka[0]=${JAM_BUKA_STANDAR[0]}`,
);

// 3. Prototype trap pada Object vs Map
const hasilProto = ujiJebakanObjectVsMap(
  [
    ['CREAMBATH-VIP', 275_000_00],
    ['POTONG-REKA', 110_000_00],
  ],
  'toString',
);
console.log(
  `Key 'toString': Object kena proto=${hasilProto.objectLiteralKenaProto} | Map.has=${hasilProto.mapAmanKetemu}, size=${hasilProto.mapUkuran}`,
);

// 4. Set dedup & irisan cabang
const hasilSet = analisisSetLayanan(
  ['POTONG-REKA', 'CREAMBATH-VIP', 'POTONG-REKA', 'FACIAL-GLOW'],
  ['STUDIO-REKAM', 'CREAMBATH-VIP', 'MIXING-AUDIO'],
);
console.log(
  `Set Melati (${hasilSet.unikMelati.length}): ${hasilSet.unikMelati.join(', ')} | Irisan=${hasilSet.tersediaDiKeduanya.join(', ')}`,
);

// 5. WeakMap + Record status summary
const daftarBooking: readonly EntriBooking[] = [
  { id: 'BK-01', tenant: 'salon-melati-rekaan', kodeLayanan: 'CREAMBATH-VIP', status: 'TERKONFIRMASI' },
  { id: 'BK-02', tenant: 'studio-senja-rekaan', kodeLayanan: 'STUDIO-REKAM', status: 'MENUNGGU' },
  { id: 'BK-03', tenant: 'salon-melati-rekaan', kodeLayanan: 'FACIAL-GLOW', status: 'TERKONFIRMASI' },
];
tandaiPrioritasBooking(daftarBooking[0], true);
const ringkasan = hitungRingkasanStatus(daftarBooking);
console.log(
  `WeakMap VIP BK-01=${cekPrioritasBooking(daftarBooking[0])} | ${LABEL_STATUS.TERKONFIRMASI}=${ringkasan.TERKONFIRMASI ?? 0}, ${LABEL_STATUS.MENUNGGU}=${ringkasan.MENUNGGU ?? 0}`,
);

// 6. Big-O: 200 layanan katalog, 200 lookup di akhir array
const katalogBesar: SlotLayananTuple[] = Array.from({ length: 200 }, (_, i) => [
  `LAY-${String(i + 1).padStart(3, '0')}`,
  100_000_00,
  60,
]);
const antreanAkhir = Array.from({ length: 50 }, () => 'LAY-200');
const hasilBigO = bandingkanBigOBooking(katalogBesar, antreanAkhir);
console.log(
  `Big-O (200 katalog x 50 lookup akhir): Nested O(n*m)=${hasilBigO.langkahNestedLoop} vs Map O(m)=${hasilBigO.langkahMapIndex} (${formatRupiahDariSen(hasilBigO.totalSen)})`,
);
