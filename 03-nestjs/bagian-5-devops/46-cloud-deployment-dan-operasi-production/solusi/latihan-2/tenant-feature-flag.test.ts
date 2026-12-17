import assert from 'node:assert/strict';
import { test } from 'node:test';

function isFeatureEnabled(globalDefault: boolean, overrides: Record<string, boolean>, tenantSlug: string): boolean {
  return tenantSlug in overrides ? overrides[tenantSlug]! : globalDefault;
}

test('Feature flag per tenant menimpa default global', () => {
  const overrides = { 'salon-vip': true };
  assert.equal(isFeatureEnabled(false, overrides, 'salon-vip'), true);
  assert.equal(isFeatureEnabled(false, overrides, 'salon-reguler'), false);
});
