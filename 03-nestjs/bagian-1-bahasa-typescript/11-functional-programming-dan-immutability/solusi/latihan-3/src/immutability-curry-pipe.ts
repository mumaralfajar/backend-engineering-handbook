export interface DraftPaket {
  readonly nama: string;
  readonly opsi: readonly string[];
}

export function tambahOpsiBeku(draft: DraftPaket, opsiBaru: string): DraftPaket {
  return Object.freeze({
    ...draft,
    opsi: Object.freeze([...draft.opsi, opsiBaru]),
  });
}

export const buatPersenPotongan =
  (persen: number) =>
  (sen: number): number =>
    Math.round(sen * (1 - persen / 100));

export function compose2<A, B, C>(luar: (b: B) => C, dalam: (a: A) => B): (a: A) => C {
  return (x: A) => luar(dalam(x));
}
