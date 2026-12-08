// File: src/notifikasi-gateway.ts
export function kirimNotifBooking(idPelanggan: string, totalSen: number): boolean {
  if (!idPelanggan.trim() || totalSen < 0) {
    return false;
  }
  return true;
}
