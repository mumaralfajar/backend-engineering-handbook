// File: src/penanganan-error.ts
// 1. Custom domain error class mewarisi Error + ES2022 cause chaining
export class BookingDomainError extends Error {
  readonly kode: string;

  constructor(kode: string, pesan: string, cause?: unknown) {
    super(pesan, { cause });
    this.name = 'BookingDomainError';
    this.kode = kode;
  }
}

// 2. Discriminated union Result/Either pattern untuk penolakan domain rutin
export type Result<T, E> =
  | { readonly ok: true; readonly nilai: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(nilai: T): Result<T, never> {
  return { ok: true, nilai };
}

export function gagal<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export interface ErrorSlot {
  readonly kode: 'DURASI_INVALID' | 'SLOT_PENUH';
  readonly pesan: string;
}

export function pesanSlotLayanan(
  sisaSlot: number,
  durasiMenit: number,
): Result<{ readonly sisaBaru: number }, ErrorSlot> {
  if (!Number.isInteger(durasiMenit) || durasiMenit <= 0) {
    return gagal({ kode: 'DURASI_INVALID', pesan: 'Durasi wajib bilangan bulat > 0.' });
  }
  if (sisaSlot <= 0) {
    return gagal({ kode: 'SLOT_PENUH', pesan: 'Slot layanan pada jam tersebut sudah penuh.' });
  }
  return ok({ sisaBaru: sisaSlot - 1 });
}

// 3. Narrowing 'unknown' dalam catch block agar aman tipe
export function ekstrakPesanError(err: unknown): string {
  if (err instanceof BookingDomainError) {
    const penyebab = err.cause instanceof Error ? ` <- ${err.cause.message}` : '';
    return `[${err.kode}] ${err.message}${penyebab}`;
  }
  if (err instanceof Error) {
    return `${err.name}: ${err.message}`;
  }
  return `Non-Error dilempar: ${String(err)}`;
}

// 4. Async Promise error handling & allSettled (menghindari unhandled rejection)
export async function prosesBatchWebhook(
  daftarId: readonly string[],
): Promise<{ readonly sukses: number; readonly gagal: number }> {
  const hasil = await Promise.allSettled(
    daftarId.map(async (id) => {
      if (id.startsWith('ERR-')) {
        throw new BookingDomainError('WEBHOOK_GAGAL', `Gagal kirim ${id}`, new RangeError('Payload invalid'));
      }
      return `OK:${id}`;
    }),
  );

  let sukses = 0;
  let totalGagal = 0;
  for (const item of hasil) {
    if (item.status === 'fulfilled') sukses++;
    else totalGagal++;
  }
  return { sukses, gagal: totalGagal };
}

// 5. Explicit Resource Management (using / await using) — dijalankan native oleh Node.js 26
export function buatKunciBookingSync(
  namaKunci: string,
  jejak: string[],
): Disposable & { catat(pesan: string): void } {
  jejak.push(`ACQUIRE_SYNC:${namaKunci}`);
  return {
    catat(pesan: string) {
      jejak.push(`WORK:${pesan}`);
    },
    [Symbol.dispose]() {
      jejak.push(`RELEASE_SYNC:${namaKunci}`);
    },
  };
}

export function buatKoneksiAsync(
  nama: string,
  jejak: string[],
): AsyncDisposable & { kirimAsync(teks: string): Promise<void> } {
  jejak.push(`OPEN_ASYNC:${nama}`);
  return {
    async kirimAsync(teks: string) {
      await Promise.resolve();
      jejak.push(`SEND_ASYNC:${teks}`);
    },
    async [Symbol.asyncDispose]() {
      await Promise.resolve();
      jejak.push(`CLOSE_ASYNC:${nama}`);
    },
  };
}
