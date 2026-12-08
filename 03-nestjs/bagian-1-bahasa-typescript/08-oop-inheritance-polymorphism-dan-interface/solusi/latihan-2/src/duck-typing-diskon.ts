export interface AturanPromo {
  potong(totalSen: number): number;
}

export class PromoPersen implements AturanPromo {
  readonly persen: number;

  constructor(persen: number) {
    this.persen = persen;
  }

  potong(totalSen: number): number {
    return Math.round((totalSen * this.persen) / 100);
  }
}

export function terapkanPromo(totalSen: number, aturan: AturanPromo): number {
  return Math.max(0, totalSen - aturan.potong(totalSen));
}
