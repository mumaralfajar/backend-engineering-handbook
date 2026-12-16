import assert from 'node:assert/strict';
import { test } from 'node:test';

class SubscriptionAgg {
  status: 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' = 'ACTIVE';
  markPastDue() {
    this.status = 'PAST_DUE';
  }
  suspend() {
    if (this.status !== 'PAST_DUE') throw new Error('Must be PAST_DUE first');
    this.status = 'SUSPENDED';
  }
}

test('SubscriptionAggregate mengikuti alur dunning BR-26', () => {
  const sub = new SubscriptionAgg();
  assert.throws(() => sub.suspend());
  sub.markPastDue();
  sub.suspend();
  assert.equal(sub.status, 'SUSPENDED');
});
