export function konversiRupiahSen(nominalSen: number): string;
export function konversiRupiahSen(teksRupiah: string): number;
export function konversiRupiahSen(nilai: number | string): string | number {
  if (typeof nilai === "number") {
    if (!Number.isSafeInteger(nilai) || nilai < 0) {
      throw new RangeError("Nominal sen harus bilangan bulat non-negatif.");
    }
    return `Rp ${Math.trunc(nilai / 100).toLocaleString("id-ID")}`;
  }

  const digit = nilai.replace(/[^0-9]/g, "");
  if (digit === "") {
    throw new TypeError(`Teks Rupiah tidak mengandung angka: '${nilai}'.`);
  }
  return Number(digit) * 100;
}
