import { createRequire } from 'node:module';

interface AturanLama {
  hitungPotonganSen(subtotalSen: number): number;
}

const require = createRequire(import.meta.url);
const aturan = require('./aturan-lama.cjs') as AturanLama;

export function hitungNetoSen(subtotalSen: number): number {
  return subtotalSen - aturan.hitungPotonganSen(subtotalSen);
}
