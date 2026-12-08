export function hitungTotalDenganPpnSen(dppSen: bigint, persenPajak: bigint): {
  readonly ppnSen: bigint;
  readonly totalSen: bigint;
} {
  const ppnSen = (dppSen * persenPajak + 50n) / 100n;
  return {
    ppnSen,
    totalSen: dppSen + ppnSen,
  };
}
