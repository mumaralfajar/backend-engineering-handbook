import { jumlahHargaSlotSen, type SlotStudio } from './domain.ts';

export function ringkasPaketStudio(daftar: readonly SlotStudio[]): string {
  const total = jumlahHargaSlotSen(daftar);
  return `PAKET_MODULAR_OK | totalSen=${total}`;
}
