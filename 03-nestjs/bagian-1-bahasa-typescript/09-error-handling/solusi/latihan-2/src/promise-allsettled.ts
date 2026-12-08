export async function ringkasNotifAsync(
  daftar: readonly string[],
): Promise<{ readonly berhasil: number; readonly ditolak: number }> {
  const hasil = await Promise.allSettled(
    daftar.map(async (item) => {
      if (item === 'BAD') throw new Error('Token invalid');
      return item;
    }),
  );

  let berhasil = 0;
  let ditolak = 0;
  for (const r of hasil) {
    if (r.status === 'fulfilled') berhasil++;
    else ditolak++;
  }
  return { berhasil, ditolak };
}
