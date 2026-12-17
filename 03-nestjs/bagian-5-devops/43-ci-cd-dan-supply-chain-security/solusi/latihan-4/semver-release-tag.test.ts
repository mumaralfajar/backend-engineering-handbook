import assert from 'node:assert/strict';
import { test } from 'node:test';

function isValidReleaseTag(tag: string): boolean {
  return /^v\d+\.\d+\.\d+$/.test(tag);
}

test('Tag rilis harus mengikuti pola SemVer vMAJOR.MINOR.PATCH', () => {
  assert.equal(isValidReleaseTag('v1.4.0'), true);
  assert.equal(isValidReleaseTag('release-1.4'), false);
});
