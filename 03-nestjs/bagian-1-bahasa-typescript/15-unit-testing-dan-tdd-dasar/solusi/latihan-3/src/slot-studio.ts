export function hitungTarifSewaStudioSen(durasiJam: number, akhirPekan: boolean): number {
  if (!Number.isInteger(durasiJam) || durasiJam <= 0 || durasiJam > 12) {
    throw new RangeError('Durasi sewa harus antara 1 sampai 12 jam.');
  }
  const perJamSen = akhirPekan ? 250_000_00 : 180_000_00;
  return durasiJam * perJamSen;
}
