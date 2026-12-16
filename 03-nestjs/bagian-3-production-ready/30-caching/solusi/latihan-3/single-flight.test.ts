import assert from 'node:assert/strict';
import test from 'node:test';

export function createSingleFlight() {
  const pending = new Map<string, Promise<unknown>>();
  return async function run<T>(key: string, loader: () => Promise<T>): Promise<T> {
    const existing = pending.get(key);
    if (existing) return existing as Promise<T>;
    const promise = loader().finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  };
}

test('singleFlight menggabungkan request paralel untuk kunci sama menjadi 1 loader', async () => {
  const run = createSingleFlight();
  let calls = 0;
  const loader = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 20));
    return 'slots-ok';
  };

  const results = await Promise.all(Array.from({ length: 10 }, () => run('t:melati:avail', loader)));
  assert.equal(calls, 1);
  assert.ok(results.every((r) => r === 'slots-ok'));
});
