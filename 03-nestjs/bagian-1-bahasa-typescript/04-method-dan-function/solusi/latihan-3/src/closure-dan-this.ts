// Closure factory menyimpan diskonPersen & prefix di lexical environment pribadi per tenant
export function buatKalkulatorDiskon(
  namaTenant: string,
  diskonPersen: number,
): (tarifSen: number) => { tiket: string; bayarSen: number } {
  let urutan = 0;
  return (tarifSen: number) => {
    urutan++;
    const potongan = Math.trunc((tarifSen * diskonPersen) / 100);
    return {
      tiket: `${namaTenant}-${urutan}`,
      bayarSen: tarifSen - potongan,
    };
  };
}

export interface StudioAdapter {
  readonly nama: string;
  renderMethodBiasa(this: StudioAdapter): string;
  readonly renderArrow: () => string;
}

export function buatStudioAdapter(nama: string): StudioAdapter {
  return {
    nama,
    renderMethodBiasa(this: StudioAdapter): string {
      return `Biasa:${this.nama}`;
    },
    renderArrow: () => `Arrow:${nama}`,
  };
}
