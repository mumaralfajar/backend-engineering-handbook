// File: src/kalkulator-poin.ts
export function hitungPoinLayanan(totalBayarSen: number, memberVip: boolean): number {
  if (!Number.isInteger(totalBayarSen) || totalBayarSen < 0) {
    throw new RangeError('Total bayar sen harus integer non-negatif.');
  }

  const poinDasar = Math.floor(totalBayarSen / 10_000_00);
  return memberVip ? poinDasar * 2 : poinDasar;
}
