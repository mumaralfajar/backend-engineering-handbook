import assert from 'node:assert/strict';
import { test } from 'node:test';

function redactPii(record: Record<string, unknown>): Record<string, unknown> {
  const blocked = new Set(['phone', 'email', 'authorization']);
  return Object.fromEntries(
    Object.entries(record).map(([k, v]) => [k, blocked.has(k.toLowerCase()) ? '[REDACTED]' : v]),
  );
}

test('Field sensitif PII di-redact sebelum ditulis ke log', () => {
  const out = redactPii({ tenant: 'salon-a', phone: '081234', email: 'a@b.id' });
  assert.equal(out.tenant, 'salon-a');
  assert.equal(out.phone, '[REDACTED]');
  assert.equal(out.email, '[REDACTED]');
});
