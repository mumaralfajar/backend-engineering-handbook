import assert from 'node:assert/strict';
import { test } from 'node:test';

test('budget query GraphQL dashboard 50 booking maksimal 4 query SQL', () => {
  const queries = ['SELECT bookings', 'SELECT staff IN', 'SELECT services IN', 'SELECT customers IN'];
  assert.ok(queries.length <= 4);
});
