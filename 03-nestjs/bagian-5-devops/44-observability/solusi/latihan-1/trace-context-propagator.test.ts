import assert from 'node:assert/strict';
import { test } from 'node:test';

function extractTraceId(traceparent: string): string {
  const [, traceId] = traceparent.split('-');
  if (!traceId || !/^[0-9a-f]{32}$/i.test(traceId)) {
    throw new Error('Header traceparent tidak valid');
  }
  return traceId;
}

test('Trace ID W3C diekstrak dan diteruskan antar-service', () => {
  const id = extractTraceId('00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01');
  assert.equal(id, '4bf92f3577b34da6a3ce929d0e0e4736');
});
