export type KategoriLayanan = 'RAMBUT' | 'AUDIO';

export interface ItemInvoice {
  readonly kode: string;
  readonly kategori: KategoriLayanan;
  readonly nominalSen: number;
}

export function hitungTotalItem(daftar: readonly ItemInvoice[]): number {
  let total = 0;
  for (const item of daftar) {
    total += item.nominalSen;
  }
  return total;
}
