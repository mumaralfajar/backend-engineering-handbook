export type AksiPesan =
  | { readonly tipe: 'OK'; readonly pesan: string }
  | { readonly tipe: 'GAGAL'; readonly kode: number };

export function assertTeksTidakKosong(val: unknown): asserts val is string {
  if (typeof val !== 'string' || val.trim() === '') {
    throw new TypeError('Teks tidak boleh kosong');
  }
}

export function renderAksi(aksi: AksiPesan): string {
  switch (aksi.tipe) {
    case 'OK':
      return aksi.pesan;
    case 'GAGAL':
      return `ERR_${aksi.kode}`;
    default: {
      const _habis: never = aksi;
      throw new Error(String(_habis));
    }
  }
}
