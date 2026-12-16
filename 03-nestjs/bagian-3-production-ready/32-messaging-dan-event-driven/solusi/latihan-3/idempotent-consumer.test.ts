import assert from 'node:assert/strict';
import test from 'node:test';

export class IdempotentActivityConsumer {
  private readonly seen = new Set<string>();
  readonly logs: string[] = [];

  consume(eventId: string, message: string): boolean {
    if (this.seen.has(eventId)) return false;
    this.seen.add(eventId);
    this.logs.push(message);
    return true;
  }
}

test('IdempotentActivityConsumer hanya mencatat 1 log meski event dikirim 3 kali', () => {
  const c = new IdempotentActivityConsumer();
  assert.equal(c.consume('evt-1', 'Booking baru'), true);
  assert.equal(c.consume('evt-1', 'Booking baru'), false);
  assert.equal(c.consume('evt-1', 'Booking baru'), false);
  assert.equal(c.logs.length, 1);
});
