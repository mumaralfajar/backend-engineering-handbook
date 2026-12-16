import assert from 'node:assert/strict';
import { test } from 'node:test';

type LedgerEv = { kind: 'IN' | 'OUT'; amount: number };

function replay(events: LedgerEv[]): number {
  return events.reduce((acc, ev) => (ev.kind === 'IN' ? acc + ev.amount : acc - ev.amount), 0);
}

test('event store replay merekonstruksi saldo dari awal', () => {
  const bal = replay([
    { kind: 'IN', amount: 100000 },
    { kind: 'OUT', amount: 25000 },
    { kind: 'IN', amount: 50000 },
  ]);
  assert.equal(bal, 125000);
});
