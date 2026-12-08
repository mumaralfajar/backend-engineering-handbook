import { pathToFileURL } from 'node:url';

export function ukurLangkahLookup(n: number): {
  readonly arrayFindLangkah: number;
  readonly mapGetLangkah: number;
} {
  const daftar: readonly (readonly [string, number])[] = Array.from(
    { length: n },
    (_, i) => [`KEY-${i + 1}`, (i + 1) * 1000],
  );
  const indeksMap = new Map<string, number>(daftar);
  const target = `KEY-${n}`;

  let arraySteps = 0;
  for (const [k] of daftar) {
    arraySteps++;
    if (k === target) break;
  }

  const mapSteps = indeksMap.has(target) ? 1 : 0;
  return { arrayFindLangkah: arraySteps, mapGetLangkah: mapSteps };
}

function jalankanCli(): void {
  const arg = process.argv[2] ?? '200';
  const n = Number(arg);
  if (!Number.isInteger(n) || n <= 0) {
    console.error('Argumen N harus bilangan bulat positif.');
    process.exit(2);
  }
  const res = ukurLangkahLookup(n);
  console.log(`N=${n} -> Array.find=${res.arrayFindLangkah} vs Map.get=${res.mapGetLangkah}`);
}

const dipanggilLangsung =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (dipanggilLangsung) {
  jalankanCli();
}
