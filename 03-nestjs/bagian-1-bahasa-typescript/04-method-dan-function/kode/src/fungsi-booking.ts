// File: src/fungsi-booking.ts
// Mendemonstrasikan function declaration vs expression vs arrow function,
// default/optional/rest parameter, overload signature, closure/hoisting/scope,
// perilaku 'this' di function biasa vs arrow function, serta rekursi pohon paket.

export interface SimpulPaket {
  readonly nama: string;
  readonly tarifDasarSen: number;
  readonly durasiMenit: number;
  readonly subPaket?: readonly SimpulPaket[];
}

// 1. Function declaration (mengalami hoisting sehingga bisa dipanggil sebelum baris deklarasi)
export function jumlahkanTarifSen(...daftarTarifSen: number[]): number {
  let total = 0;
  for (const sen of daftarTarifSen) {
    total += sen;
  }
  return total;
}

// 2. Function expression + parameter default dan optional
export const hitungTotalBookingSen = function (
  tarifDasarSen: number,
  diskonPersen = 0,
  catatan?: string,
): { totalSen: number; ringkasanCatatan: string } {
  const potonganSen = Math.trunc((tarifDasarSen * diskonPersen) / 100);
  const ringkasanCatatan = catatan?.trim() ? catatan.trim() : "Tanpa catatan";
  return {
    totalSen: tarifDasarSen - potonganSen,
    ringkasanCatatan,
  };
};

// 3. Arrow function ringkas
export const formatRupiahSen = (sen: number): string =>
  `Rp ${Math.trunc(sen / 100).toLocaleString("id-ID")}`;

// 4. Function overload signature (100% erasable untuk Node.js 26!)
export function formatLabelDurasi(menit: number): string;
export function formatLabelDurasi(teksIsoDurasi: string): number;
export function formatLabelDurasi(nilai: number | string): string | number {
  if (typeof nilai === "number") {
    const jam = Math.trunc(nilai / 60);
    const sisaMenit = nilai % 60;
    return `${jam}j ${sisaMenit}m`;
  }
  const angkaMenit = Number(nilai.replace(/[^0-9]/g, ""));
  if (!Number.isSafeInteger(angkaMenit) || angkaMenit <= 0) {
    throw new RangeError(`Format durasi tidak valid: ${nilai}`);
  }
  return angkaMenit;
}

// 5. Closure + lexical scope: fungsi pabrik mengingat variabel biayaAdminSen dan prefixTenant
export function buatPenghitungTenant(
  prefixTenant: string,
  biayaAdminSen: number,
): (nominalSen: number) => { label: string; totalSen: number } {
  let nomorUrut = 0; // State tertutup (closed-over) di dalam lexical scope
  return (nominalSen: number) => {
    nomorUrut++;
    return {
      label: `${prefixTenant}#${nomorUrut}`,
      totalSen: nominalSen + biayaAdminSen,
    };
  };
}

// 6. Perbandingan 'this' pada method function biasa vs arrow callback
export interface AkunSalon {
  readonly namaTenant: string;
  ambilTagBiasa(this: AkunSalon): string;
  readonly ambilTagArrow: () => string;
}

export function buatAkunSalon(namaTenant: string): AkunSalon {
  const objek: AkunSalon = {
    namaTenant,
    ambilTagBiasa(this: AkunSalon): string {
      return `Tenant:${this.namaTenant}`;
    },
    ambilTagArrow: () => `ArrowTenant:${namaTenant}`,
  };
  return objek;
}

// 7. Rekursi pohon paket bertingkat dengan base case & maxDepth guard
export function hitungPaketRekursif(
  node: SimpulPaket,
  kedalaman = 0,
  maksKedalaman = 6,
): { totalSen: number; totalMenit: number } {
  if (kedalaman > maksKedalaman) {
    throw new RangeError(`Struktur paket melewati batas kedalaman ${maksKedalaman}.`);
  }
  let totalSen = node.tarifDasarSen;
  let totalMenit = node.durasiMenit;
  for (const anak of node.subPaket ?? []) {
    const sub = hitungPaketRekursif(anak, kedalaman + 1, maksKedalaman);
    totalSen += sub.totalSen;
    totalMenit += sub.totalMenit;
  }
  return { totalSen, totalMenit };
}
