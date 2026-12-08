export interface ProfilCabang {
  readonly id: string;
  readonly nama: string;
  readonly aktif: boolean;
  readonly catatanInternal: string;
}

export type UpdateProfilDto = Partial<Pick<ProfilCabang, 'nama' | 'aktif'>>;
export type PublikCabang = Omit<ProfilCabang, 'catatanInternal'>;
export type PetaAktif = Record<'melati' | 'senja', boolean>;

export type BekukanSemua<T> = {
  readonly [K in keyof T]: T[K];
};

export type EkstrakSukses<T> = T extends { readonly ok: true; readonly data: infer D } ? D : never;

export function gabungProfilPublik(
  dasar: BekukanSemua<PublikCabang>,
  pembaruan: UpdateProfilDto,
): BekukanSemua<PublikCabang> {
  return {
    id: dasar.id,
    nama: pembaruan.nama ?? dasar.nama,
    aktif: pembaruan.aktif ?? dasar.aktif,
  };
}
