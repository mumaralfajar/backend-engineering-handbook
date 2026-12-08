export interface PengaturanBooking {
  readonly tenantSlug: string;
  readonly opsi?: {
    readonly dpPersen?: number;
    readonly biayaLayananSen?: number;
    readonly labelCabang?: string | null;
  };
}

export interface KonfigurasiTerpadu {
  readonly tenantSlug: string;
  readonly dpPersen: number;
  readonly biayaLayananSen: number;
  readonly labelCabang: string;
}

export function terapkanDefaultBooking(input: PengaturanBooking): KonfigurasiTerpadu {
  // Wajib memakai ?? agar nilai 0 (tanpa DP atau gratis biaya layanan) tidak ditimpa default
  const dpPersen = input.opsi?.dpPersen ?? 30;
  const biayaLayananSen = input.opsi?.biayaLayananSen ?? 500_000;
  let labelCabang: string | null | undefined = input.opsi?.labelCabang;
  labelCabang ??= "Studio Utama";

  return {
    tenantSlug: input.tenantSlug,
    dpPersen,
    biayaLayananSen,
    labelCabang,
  };
}
