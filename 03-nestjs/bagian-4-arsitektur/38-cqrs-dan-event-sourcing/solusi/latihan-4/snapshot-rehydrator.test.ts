import assert from 'node:assert/strict';
import { test } from 'node:test';

function rehydrate(snapshot: { seq: number; val: number }, tail: { seq: number; delta: number }[]): number {
  return tail.filter((e) => e.seq > snapshot.seq).reduce((acc, e) => acc + e.delta, snapshot.val);
}

test('snapshot rehydrator hanya memutar ulang event setelah seq snapshot', () => {
  const total = rehydrate({ seq: 2, val: 150 }, [
    { seq: 1, delta: 100 },
    { seq: 2, delta: 50 },
    { seq: 3, delta: 25 },
  ]);
  assert.equal(total, 175);
});
