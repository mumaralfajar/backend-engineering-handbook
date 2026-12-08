export interface SesiKlien {
  readonly id: string;
}

const cacheTag = new WeakMap<SesiKlien, readonly string[]>();

export function simpanTagSesi(sesi: SesiKlien, tags: readonly string[]): void {
  cacheTag.set(sesi, [...new Set(tags)].toSorted());
}

export function ambilTagSesi(sesi: SesiKlien): readonly string[] {
  return cacheTag.get(sesi) ?? [];
}

export function buatKatalogMap(
  pasangan: readonly (readonly [string, number])[],
): Map<string, number> {
  return new Map(pasangan);
}
