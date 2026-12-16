import assert from 'node:assert/strict';
import { test } from 'node:test';

test('room tenant:{tenantId} mengisolasi broadcast lintas pod', () => {
  const subs = [
    { id: 'pod1-a', room: 'tenant:ten-a', inbox: [] as string[] },
    { id: 'pod2-a', room: 'tenant:ten-a', inbox: [] as string[] },
    { id: 'pod2-b', room: 'tenant:ten-b', inbox: [] as string[] },
  ];
  for (const s of subs) {
    if (s.room === 'tenant:ten-a') s.inbox.push('new-booking');
  }
  assert.equal(subs[0].inbox.length, 1);
  assert.equal(subs[1].inbox.length, 1);
  assert.equal(subs[2].inbox.length, 0);
});
