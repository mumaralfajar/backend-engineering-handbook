export interface PengajuanSlot {
  readonly tenantSlug: string;
  readonly durasiMenit: number;
  readonly totalTagihanSen: number;
  readonly terverifikasiOtp: boolean;
}

export type KeputusanSlot =
  | { readonly diterima: true; readonly kode: "OK" }
  | { readonly diterima: false; readonly alasan: string };

export function periksaPengajuan(data: PengajuanSlot): KeputusanSlot {
  // Guard clauses menyingkirkan semua jalur penolakan lebih dulu (early return)
  if (data.tenantSlug.trim() === "") {
    return { diterima: false, alasan: "Tenant tidak boleh kosong." };
  }
  if (!Number.isSafeInteger(data.durasiMenit) || data.durasiMenit < 15 || data.durasiMenit > 480) {
    return { diterima: false, alasan: "Durasi slot wajib 15..480 menit." };
  }
  if (!Number.isSafeInteger(data.totalTagihanSen) || data.totalTagihanSen < 0) {
    return { diterima: false, alasan: "Tagihan tidak valid." };
  }
  if (!data.terverifikasiOtp && data.totalTagihanSen > 30_000_000) {
    return { diterima: false, alasan: "Transaksi > Rp 300.000 wajib verifikasi OTP." };
  }

  return { diterima: true, kode: "OK" };
}
