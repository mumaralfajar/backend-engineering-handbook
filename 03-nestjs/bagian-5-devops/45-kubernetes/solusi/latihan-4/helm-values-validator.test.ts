import assert from 'node:assert/strict';
import { test } from 'node:test';

function isHelmValuesSafe(valuesText: string): boolean {
  return !/(tag:\s*latest|:latest)/i.test(valuesText) && !/password:\s*["']?[a-z0-9]{6,}/i.test(valuesText);
}

test('Helm values.yaml menolak tag :latest dan secret plaintext', () => {
  assert.equal(isHelmValuesSafe('image:\n  tag: v1.4.0\nexistingSecret: antrerapi-secrets\n'), true);
  assert.equal(isHelmValuesSafe('image:\n  tag: latest\n'), false);
});
