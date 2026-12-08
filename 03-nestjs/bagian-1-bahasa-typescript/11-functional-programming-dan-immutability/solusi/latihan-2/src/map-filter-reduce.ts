export interface BarisBooking {
  readonly tenant: string;
  readonly aktif: boolean;
  readonly tarifSen: number;
}

export function totalTarifAktif(
  daftar: readonly BarisBooking[],
  tenant: string,
): number {
  return daftar
    .filter((b) => b.aktif && b.tenant === tenant)
    .map((b) => b.tarifSen)
    .reduce((acc, n) => acc + n, 0);
}
