import { pathToFileURL } from 'node:url';

const POLA_BOOKING = /^BK-(?<tenant>MLT|SNJ)-(?<periode>\d{6})-(?<urut>\d{4})$/;

export function validasiKode(kode: string): {
  readonly ok: boolean;
  readonly tenant?: string;
  readonly periode?: string;
  readonly urut?: string;
} {
  const m = POLA_BOOKING.exec(kode);
  if (!m?.groups) return { ok: false };
  return {
    ok: true,
    tenant: m.groups.tenant,
    periode: m.groups.periode,
    urut: m.groups.urut,
  };
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  const input = process.argv[2] ?? '';
  const res = validasiKode(input);
  if (!res.ok) {
    console.error(`Format kode booking salah: '${input}'.`);
    process.exit(2);
  }
  console.log(`SAH tenant=${res.tenant} periode=${res.periode} urut=${res.urut}`);
}
