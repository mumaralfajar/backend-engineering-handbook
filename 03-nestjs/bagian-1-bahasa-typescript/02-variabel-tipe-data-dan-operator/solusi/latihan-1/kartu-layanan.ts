export interface KartuLayanan {
  readonly kode: string;
  readonly nama: string;
  readonly durasiMenit: number;
  readonly tarifSen: number;
  readonly aktif: boolean;
}

export function formatKartuLayanan(kartu: KartuLayanan): string {
  const tarifRupiah = Math.trunc(kartu.tarifSen / 100);
  const statusTeks = kartu.aktif ? "AKTIF" : "NONAKTIF";
  return `[${statusTeks}] ${kartu.kode} - ${kartu.nama} (${kartu.durasiMenit} menit) · Rp ${tarifRupiah.toLocaleString("id-ID")}`;
}

if (import.meta.main) {
  const kartuContoh: KartuLayanan = {
    kode: "SLN-01",
    nama: "Creambath Aromaterapi",
    durasiMenit: 60,
    tarifSen: 15_000_000,
    aktif: true,
  };
  console.log(formatKartuLayanan(kartuContoh));
}
