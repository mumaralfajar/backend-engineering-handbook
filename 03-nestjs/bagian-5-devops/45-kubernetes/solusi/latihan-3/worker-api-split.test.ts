import assert from 'node:assert/strict';
import { test } from 'node:test';

function validateWorkloadSplit(workloads: Array<{ name: string; roles: string[] }>): boolean {
  return !workloads.some((w) => w.roles.includes('http-api') && w.roles.includes('bullmq-worker'));
}

test('Worker BullMQ harus berada di Deployment terpisah dari HTTP API', () => {
  assert.equal(
    validateWorkloadSplit([
      { name: 'antrerapi-api', roles: ['http-api'] },
      { name: 'antrerapi-worker', roles: ['bullmq-worker'] },
    ]),
    true,
  );
  assert.equal(validateWorkloadSplit([{ name: 'all-in-one', roles: ['http-api', 'bullmq-worker'] }]), false);
});
