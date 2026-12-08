export interface StrategiHarga {
  readonly nama: string;
  hitungTotalSen(subtotalSen: number): number;
}

export const strategiMember: StrategiHarga = {
  nama: 'MEMBER',
  hitungTotalSen: (s) => Math.round((s * 85) / 100),
};

export const strategiTamu: StrategiHarga = {
  nama: 'TAMU',
  hitungTotalSen: (s) => s,
};

export function terapkanStrategiHarga(subtotalSen: number, strategi: StrategiHarga): number {
  return strategi.hitungTotalSen(subtotalSen);
}
