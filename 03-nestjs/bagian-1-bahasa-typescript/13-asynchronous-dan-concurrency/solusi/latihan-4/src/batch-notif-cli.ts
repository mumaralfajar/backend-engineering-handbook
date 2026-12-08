import { fileURLToPath } from 'node:url';

export async function kirimBatchNotifAsync(
  batasMs: number,
  daftarId: readonly string[],
): Promise<{ readonly terkirim: number; readonly gagal: number }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), batasMs);
  try {
    const hasil = await Promise.allSettled(
      daftarId.map(async (id) => {
        ac.signal.throwIfAborted();
        await new Promise((r) => setTimeout(r, 15));
        ac.signal.throwIfAborted();
        return id;
      }),
    );
    const terkirim = hasil.filter((x) => x.status === 'fulfilled').length;
    return { terkirim, gagal: hasil.length - terkirim };
  } finally {
    clearTimeout(timer);
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const batas = Number(process.argv[2] ?? 'NaN');
  if (!Number.isInteger(batas) || batas <= 0) {
    console.error('BATAS_INVALID');
    process.exit(2);
  }
  const ringkasan = await kirimBatchNotifAsync(batas, ['MLT-1', 'SNJ-2']);
  if (ringkasan.gagal > 0) {
    console.error(`BATCH_DIBATALKAN gagal=${ringkasan.gagal}`);
    process.exit(2);
  }
  console.log(`NOTIF_OK terkirim=${ringkasan.terkirim}`);
}
