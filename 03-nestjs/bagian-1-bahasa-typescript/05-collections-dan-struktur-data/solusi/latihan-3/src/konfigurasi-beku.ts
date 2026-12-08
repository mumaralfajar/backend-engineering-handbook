export type PaketStudio = 'DASAR' | 'REKAMAN' | 'MASTERING';

export const TARIF_PAKET = {
  DASAR: 250_000_00,
  REKAMAN: 600_000_00,
  MASTERING: 450_000_00,
} as const satisfies Record<PaketStudio, number>;

export function hitungTotalPaket(pilihan: readonly PaketStudio[]): number {
  let total = 0;
  for (const p of pilihan) {
    total += TARIF_PAKET[p];
  }
  return total;
}

// Menunjukkan Object.freeze hanya membekukan 1 level (shallow)
export function buatKonfigShallow(): {
  readonly tenant: string;
  readonly tag: string[];
} {
  return Object.freeze({
    tenant: 'studio-senja-rekaan',
    tag: ['audio'],
  });
}
