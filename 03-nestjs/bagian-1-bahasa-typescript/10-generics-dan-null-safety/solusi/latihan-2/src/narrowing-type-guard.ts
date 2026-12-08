export interface PaketStudio {
  readonly jenis: 'STUDIO';
  readonly namaStudio: string;
  readonly biayaTambahanSen?: number | null;
}

export type StatusSlot = 'TERSEDIA' | 'PENUH';

export function adalahPaketStudio(nilai: unknown): nilai is PaketStudio {
  if (typeof nilai !== 'object' || nilai === null) {
    return false;
  }
  const obj = nilai as Record<string, unknown>;
  return obj['jenis'] === 'STUDIO' && typeof obj['namaStudio'] === 'string';
}

export function ambilBiayaTambahan(paket: PaketStudio): number {
  return paket.biayaTambahanSen ?? 50_000;
}

export function formatStatusSlot(status: StatusSlot): string {
  switch (status) {
    case 'TERSEDIA':
      return 'OK';
    case 'PENUH':
      return 'FULL';
    default: {
      const _habis: never = status;
      throw new Error(`Status tak dikenal: ${String(_habis)}`);
    }
  }
}
