export function buatPengali(faktor: number): (nilai: number) => number {
  return (nilai) => nilai * faktor;
}

export function terapkanDaftar(
  daftar: readonly number[],
  transform: (nilai: number) => number,
): readonly number[] {
  return daftar.map(transform);
}
