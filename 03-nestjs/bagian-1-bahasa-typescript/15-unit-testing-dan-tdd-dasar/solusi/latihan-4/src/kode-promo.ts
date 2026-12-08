export function apakahKodePromoAktif(kode: string): boolean {
  const bersih = kode.trim().toUpperCase();
  return bersih === 'MELATI10' || bersih === 'SENJA20';
}
