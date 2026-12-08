import { fileURLToPath } from 'node:url';

export interface PaketLayanan {
  readonly tenant: string;
  readonly hargaSen: number;
}

const DATA: readonly PaketLayanan[] = [
  { tenant: 'melati', hargaSen: 150_000 },
  { tenant: 'melati', hargaSen: 100_000 },
  { tenant: 'senja', hargaSen: 350_000 },
];

export function rekapTenant(tenant: string | undefined): { readonly jumlah: number; readonly totalSen: number } | null {
  if (!tenant || tenant.trim() === '') return null;
  const cocok = DATA.filter((p) => p.tenant === tenant.trim().toLowerCase());
  if (cocok.length === 0) return null;
  const totalSen = cocok.map((p) => p.hargaSen).reduce((a, b) => a + b, 0);
  return { jumlah: cocok.length, totalSen };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const rekap = rekapTenant(process.argv[2]);
  if (!rekap) {
    console.error(`TENANT_TIDAK_ADA=${process.argv[2] ?? ''}`);
    process.exit(2);
  }
  console.log(`REKAP_OK jumlah=${rekap.jumlah} total=${rekap.totalSen}`);
}
