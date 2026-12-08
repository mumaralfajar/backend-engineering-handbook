export interface SlotStudio {
  readonly id: string;
  readonly hargaSen: number;
}

export function jumlahHargaSlotSen(daftar: readonly SlotStudio[]): number {
  return daftar.reduce((acc, item) => acc + item.hargaSen, 0);
}
