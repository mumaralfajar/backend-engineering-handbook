import assert from 'node:assert/strict';
import test from 'node:test';

export function isOriginAllowed(
  apiKey: string,
  origin: string | undefined,
  registry: Record<string, string[]>,
): boolean {
  if (!origin) return false;
  const allowlist = registry[apiKey];
  if (!allowlist) return false;
  return allowlist.includes(origin);
}

test('isOriginAllowed hanya mengizinkan origin pada allowlist API key widget', () => {
  const reg = { wk_1: ['https://salonmelati.co.id'] };
  assert.equal(isOriginAllowed('wk_1', 'https://salonmelati.co.id', reg), true);
  assert.equal(isOriginAllowed('wk_1', 'https://attacker.test', reg), false);
  assert.equal(isOriginAllowed('wk_unknown', 'https://salonmelati.co.id', reg), false);
});
