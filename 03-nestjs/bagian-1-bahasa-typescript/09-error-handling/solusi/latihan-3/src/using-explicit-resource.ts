export function jalankanDenganKunci(log: string[], lemparError: boolean): void {
  using _kunci = {
    [Symbol.dispose]() {
      log.push('DISPOSED');
    },
  };
  log.push('MASUK');
  if (lemparError) throw new Error('Gagal di dalam blok');
}

export async function jalankanAsyncDispose(log: string[]): Promise<void> {
  await using _conn = {
    async [Symbol.asyncDispose]() {
      await Promise.resolve();
      log.push('ASYNC_DISPOSED');
    },
  };
  log.push('KERJA_ASYNC');
}
