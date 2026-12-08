export type Tenant = 'melati' | 'senja';
export type ModulRute = 'booking' | 'tagihan';
export type RuteApi = `/api/${Tenant}/${ModulRute}`;

export const RUTE_TERDAFTAR = {
  bookingMelati: '/api/melati/booking',
  tagihanSenja: '/api/senja/tagihan',
} as const satisfies Record<string, RuteApi>;
