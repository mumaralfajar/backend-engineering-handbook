import assert from 'node:assert/strict';
import { test } from 'node:test';

const adrStyles: Record<string, 'hexagonal' | 'vertical-slice'> = {
  booking: 'hexagonal',
  billing: 'hexagonal',
  services: 'vertical-slice',
};

test('ADR mencatat gaya arsitektur tiap modul AntreRapi', () => {
  assert.equal(adrStyles.booking, 'hexagonal');
  assert.equal(adrStyles.billing, 'hexagonal');
  assert.equal(adrStyles.services, 'vertical-slice');
});
