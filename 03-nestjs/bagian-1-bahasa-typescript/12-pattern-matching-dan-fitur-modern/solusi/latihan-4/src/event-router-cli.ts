import { fileURLToPath } from 'node:url';

export type Tenant = 'melati' | 'senja';
export type EventType = `${Tenant}:BOOKING_BARU` | `${Tenant}:BATAL`;

export function ruteEvent(ev: string | undefined): { readonly target: string } | null {
  switch (ev) {
    case 'melati:BOOKING_BARU':
      return { target: 'ANTRIAN_MELATI_MASUK' };
    case 'melati:BATAL':
      return { target: 'ANTRIAN_MELATI_REFUND' };
    case 'senja:BOOKING_BARU':
      return { target: 'ANTRIAN_SENJA_STUDIO' };
    case 'senja:BATAL':
      return { target: 'ANTRIAN_SENJA_REFUND' };
    default:
      return null;
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const hasil = ruteEvent(process.argv[2]);
  if (!hasil) {
    console.error(`EVENT_TIDAK_DIKENAL=${process.argv[2] ?? ''}`);
    process.exit(2);
  }
  console.log(`ROUTE_OK=${hasil.target}`);
}
