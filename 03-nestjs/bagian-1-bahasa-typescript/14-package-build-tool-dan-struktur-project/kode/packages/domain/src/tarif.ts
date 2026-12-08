// File: packages/domain/src/tarif.ts
export interface PaketLayanan {
  readonly kode: string;
  readonly merek: 'salon-melati-rekaan' | 'studio-senja-rekaan';
  readonly tarifSen: number;
}

export function hitungTotalPaketSen(daftar: readonly PaketLayanan[]): number {
  let totalSen = 0;
  for (const item of daftar) {
    if (!Number.isInteger(item.tarifSen) || item.tarifSen < 0) {
      throw new RangeError(`Tarif sen tidak valid untuk ${item.kode}`);
    }
    totalSen += item.tarifSen;
  }
  return totalSen;
}
