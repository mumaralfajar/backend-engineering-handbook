import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function pickRuntime(kind: 'webhook' | 'bullmq-worker' | 'socketio'): string {
  if (kind === 'webhook') return 'cloud-run-functions';
  if (kind === 'bullmq-worker') return 'cloud-run-worker-pool';
  return 'cloud-run-service-min1';
}

describe('Latihan 3 — Workload Placement', () => {
  it('memisahkan webhook serverless dari worker pool dan Socket.IO persisten', () => {
    assert.equal(pickRuntime('webhook'), 'cloud-run-functions');
    assert.equal(pickRuntime('bullmq-worker'), 'cloud-run-worker-pool');
    assert.equal(pickRuntime('socketio'), 'cloud-run-service-min1');
  });
});
