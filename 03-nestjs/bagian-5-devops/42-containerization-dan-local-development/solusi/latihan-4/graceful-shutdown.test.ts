import assert from 'node:assert/strict';
import { test } from 'node:test';

test('Graceful shutdown menunggu request aktif selesai sebelum status STOPPED', async () => {
  let activeRequests = 1;
  let state = 'RUNNING';

  const shutdownPromise = (async () => {
    state = 'DRAINING';
    while (activeRequests > 0) {
      await new Promise((r) => setTimeout(r, 5));
    }
    state = 'STOPPED';
  })();

  assert.equal(state, 'DRAINING');
  activeRequests = 0;
  await shutdownPromise;
  assert.equal(state, 'STOPPED');
});
