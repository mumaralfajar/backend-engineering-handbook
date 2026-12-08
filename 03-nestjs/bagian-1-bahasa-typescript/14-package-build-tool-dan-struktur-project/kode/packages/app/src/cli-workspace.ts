// File: packages/app/src/cli-workspace.ts
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { hitungTotalPaketSen, type PaketLayanan } from '@rekaan/domain';

interface ModulPajakCjs {
  hitungPajakLayananSen(subtotalSen: number, tarifPersen: number): number;
}

const require = createRequire(import.meta.url);
const jalurCjs = import.meta.url.endsWith('.ts')
  ? './legacy-pajak.cjs'
  : '../src/legacy-pajak.cjs';
const modulPajak = require(jalurCjs) as ModulPajakCjs;

export function hitungGrandTotalSen(daftar: readonly PaketLayanan[]): {
  subtotalSen: number;
  pajakSen: number;
  grandTotalSen: number;
} {
  const subtotalSen = hitungTotalPaketSen(daftar);
  const pajakSen = modulPajak.hitungPajakLayananSen(subtotalSen, 11);
  return {
    subtotalSen,
    pajakSen,
    grandTotalSen: subtotalSen + pajakSen,
  };
}

const apakahMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (apakahMain) {
  const ringkasan = hitungGrandTotalSen([
    { kode: 'SMR-POTONG', merek: 'salon-melati-rekaan', tarifSen: 100_000_00 },
    { kode: 'SSR-POTRET', merek: 'studio-senja-rekaan', tarifSen: 200_000_00 },
  ]);
  console.log(
    '=== salon-melati-rekaan & studio-senja-rekaan — pnpm Workspace ===',
  );
  console.log(
    `Workspace ESM+CJS | subtotalSen=${ringkasan.subtotalSen} | pajakSen=${ringkasan.pajakSen} | grandTotalSen=${ringkasan.grandTotalSen}`,
  );
}
