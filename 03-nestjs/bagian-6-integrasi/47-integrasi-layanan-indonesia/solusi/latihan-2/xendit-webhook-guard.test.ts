import assert from 'node:assert/strict';
import { timingSafeEqual } from 'node:crypto';
import { describe, it } from 'node:test';

class XenditCallbackGuard {
  private readonly seen = new Set<string>();

  process(callbackToken: string, expectedToken: string, eventId: string): 'APPLIED' | 'DUPLICATE' | 'REJECTED' {
    const a = Buffer.from(callbackToken, 'utf8');
    const b = Buffer.from(expectedToken, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return 'REJECTED';
    }
    if (this.seen.has(eventId)) return 'DUPLICATE';
    this.seen.add(eventId);
    return 'APPLIED';
  }
}

describe('Latihan 2 — Xendit Callback Guard', () => {
  it('menolak token salah dan menduplikasi eventId yang sama', () => {
    const guard = new XenditCallbackGuard();
    assert.equal(guard.process('salah', 'xnd-token', 'evt-1'), 'REJECTED');
    assert.equal(guard.process('xnd-token', 'xnd-token', 'evt-1'), 'APPLIED');
    assert.equal(guard.process('xnd-token', 'xnd-token', 'evt-1'), 'DUPLICATE');
  });
});
