// File: src/pola-modern.ts
// 1. Template literal types untuk menyusun kombinasi nama event & rute secara aman tipe
export type TenantKode = 'salon-melati-rekaan' | 'studio-senja-rekaan';
export type AksiBooking = 'BOOKING_BARU' | 'BOOKING_BATAL';
export type NamaEventDomain = `${TenantKode}:${AksiBooking}`;

export interface KonfigTenant {
  readonly aktif: boolean;
  readonly maksSlotPerJam: number;
  readonly jalurNotif: 'WA' | 'EMAIL';
}

// 2. Operator 'satisfies': memvalidasi kontrak KonfigTenant TANPA melebar ke tipe umum
export const KONFIG_TENANT = {
  'salon-melati-rekaan': { aktif: true, maksSlotPerJam: 6, jalurNotif: 'WA' },
  'studio-senja-rekaan': { aktif: true, maksSlotPerJam: 3, jalurNotif: 'EMAIL' },
} as const satisfies Record<TenantKode, KonfigTenant>;

// 3. Discriminated union + exhaustiveness 'never' + type guard 'is' + assertion function
export type EventPlatform =
  | { readonly tipe: 'SLOT_DIPESAN'; readonly eventKey: NamaEventDomain; readonly nilaiSen: number }
  | { readonly tipe: 'SLOT_DIBATALKAN'; readonly eventKey: NamaEventDomain; readonly alasan: string };

export function pastikanTuntas(sisa: never): never {
  throw new Error(`Event tidak tertangani: ${JSON.stringify(sisa)}`);
}

export function assertNominalPositif(nilai: unknown): asserts nilai is number {
  if (typeof nilai !== 'number' || !Number.isFinite(nilai) || nilai <= 0) {
    throw new RangeError(`Nominal sen wajib angka positif, terima: ${String(nilai)}`);
  }
}

export function adalahEventBooking(x: unknown): x is EventPlatform {
  if (typeof x !== 'object' || x === null) {
    return false;
  }
  const obj = x as Record<string, unknown>;
  return (
    (obj['tipe'] === 'SLOT_DIPESAN' || obj['tipe'] === 'SLOT_DIBATALKAN') &&
    typeof obj['eventKey'] === 'string'
  );
}

export function formatRingkasanEvent(ev: EventPlatform): string {
  switch (ev.tipe) {
    case 'SLOT_DIPESAN':
      return `PESAN[${ev.eventKey}]=${ev.nilaiSen}sen`;
    case 'SLOT_DIBATALKAN':
      return `BATAL[${ev.eventKey}]:${ev.alasan}`;
    default:
      return pastikanTuntas(ev);
  }
}
