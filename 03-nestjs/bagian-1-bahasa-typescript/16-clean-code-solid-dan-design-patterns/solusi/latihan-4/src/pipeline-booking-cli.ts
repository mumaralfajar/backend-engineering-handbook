import { pathToFileURL } from 'node:url';

export interface RequestDto {
  readonly token: string;
  readonly tenant: string;
}

export type Step = (req: RequestDto, next: () => { ok: boolean; pesan: string }) => {
  ok: boolean;
  pesan: string;
};

export function jalankanGuardChain(req: RequestDto): { ok: boolean; pesan: string } {
  const steps: Step[] = [
    (r, next) =>
      r.token.startsWith('JWT-') ? next() : { ok: false, pesan: 'Token wajib diawali JWT-' },
    (r, next) =>
      r.tenant === 'salon-melati-rekaan' || r.tenant === 'studio-senja-rekaan'
        ? next()
        : { ok: false, pesan: `Tenant tidak dikenal: ${r.tenant}` },
  ];

  let next: () => { ok: boolean; pesan: string } = () => ({
    ok: true,
    pesan: `LOLOS_PIPELINE | tenant=${req.tenant}`,
  });

  for (let i = steps.length - 1; i >= 0; i--) {
    const cur = steps[i];
    const down = next;
    next = () => cur(req, down);
  }
  return next();
}

const apakahMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (apakahMain) {
  const args = process.argv.slice(2);
  if (args.length !== 2) {
    console.error('Pemakaian: pipeline-booking-cli <token> <tenant>');
    process.exit(2);
  }
  const hasil = jalankanGuardChain({ token: args[0], tenant: args[1] });
  if (hasil.ok) {
    console.log(hasil.pesan);
    process.exit(0);
  } else {
    console.error(hasil.pesan);
    process.exit(2);
  }
}
