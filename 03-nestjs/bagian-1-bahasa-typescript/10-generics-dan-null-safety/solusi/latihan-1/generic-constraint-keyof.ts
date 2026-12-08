export function petakanKolom<T extends object, K extends keyof T>(
  daftar: readonly T[],
  kunci: K,
): Array<T[K]> {
  return daftar.map((item) => item[kunci]);
}
