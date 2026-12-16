import assert from 'node:assert/strict';
import test from 'node:test';

export async function runWithTimeout<T>(work: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timeout')), timeoutMs);
  try {
    return await work(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

test('runWithTimeout membatalkan operasi yang melebihi batas waktu', async () => {
  await assert.rejects(
    () =>
      runWithTimeout(
        (signal) =>
          new Promise((_, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason));
          }),
        15,
      ),
    /Request timeout/,
  );
});
