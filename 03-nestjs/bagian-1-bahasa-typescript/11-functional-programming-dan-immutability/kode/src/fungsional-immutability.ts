// File: src/fungsional-immutability.ts
export interface LayananBooking {
  readonly id: string;
  readonly tenant: string;
  readonly hargaSen: number;
  readonly durasiMenit: number;
  readonly tag: readonly string[];
}

// 1. First-class function & Higher-Order Function (mengembalikan fungsi predikat)
export function buatFilterHargaMin(batasSen: number): (item: LayananBooking) => boolean {
  return (item) => item.hargaSen >= batasSen;
}

// 2. Pure function + pipeline deklaratif map / filter / reduce
export function hitungTotalFilterSen(
  daftar: readonly LayananBooking[],
  predikat: (item: LayananBooking) => boolean,
): number {
  return daftar
    .filter(predikat)
    .map((item) => item.hargaSen)
    .reduce((akumulasi, harga) => akumulasi + harga, 0);
}

// 3. Immutability: spread non-destruktif pada object & readonly array
export function tambahTagNonDestruktif(
  item: LayananBooking,
  tagBaru: string,
): LayananBooking {
  if (item.tag.includes(tagBaru)) {
    return item;
  }
  return {
    ...item,
    tag: [...item.tag, tagBaru],
  };
}

// Object.freeze bersifat dangkal (shallow): pastikan nested array ikut dibekukan bila dibagikan
export function bekukanKonfigDalam(namaTenant: string, kodeFitur: readonly string[]) {
  return Object.freeze({
    namaTenant,
    kodeFitur: Object.freeze([...kodeFitur]),
  });
}

// 4. Currying & Function Composition
export const terapkanDiskonCurry =
  (persen: number) =>
  (hargaSen: number): number => {
    const faktor = 1 - persen / 100;
    return Math.round(hargaSen * faktor);
  };

export function pipe2<A, B, C>(pertama: (a: A) => B, kedua: (b: B) => C): (a: A) => C {
  return (masukan: A) => kedua(pertama(masukan));
}
