export type SlotTuple = readonly [kode: string, tarifSen: number];

export function urutDanRingkasSlot(slots: readonly SlotTuple[]): {
  readonly terurutNaik: readonly SlotTuple[];
  readonly totalSen: number;
} {
  const terurutNaik = slots.toSorted((a, b) => a[1] - b[1]);
  const totalSen = slots.reduce((acc, [, tarif]) => acc + tarif, 0);
  return { terurutNaik, totalSen };
}
