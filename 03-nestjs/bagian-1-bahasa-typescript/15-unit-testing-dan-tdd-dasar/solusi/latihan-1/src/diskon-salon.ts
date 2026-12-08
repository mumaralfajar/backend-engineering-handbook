export function hitungDiskonMemberSen(subtotalSen: number, member: boolean): number {
  if (!Number.isInteger(subtotalSen) || subtotalSen < 0) {
    throw new RangeError('Subtotal sen harus non-negatif.');
  }
  const persen = member && subtotalSen >= 100_000_00 ? 15 : 0;
  return Math.round((subtotalSen * (100 - persen)) / 100);
}
