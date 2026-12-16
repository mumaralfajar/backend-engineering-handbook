import assert from 'node:assert/strict';
import { test } from 'node:test';

function pickTransport(bidirectional: boolean): 'websocket' | 'sse' {
  return bidirectional ? 'websocket' : 'sse';
}

test('memilih SSE untuk stream satu arah dan WebSocket untuk komunikasi dua arah', () => {
  assert.equal(pickTransport(false), 'sse');
  assert.equal(pickTransport(true), 'websocket');
});
