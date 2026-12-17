import assert from 'node:assert/strict';
import { test } from 'node:test';

function verifyComposeHealthcheck(yamlText: string): boolean {
  return yamlText.includes('healthcheck:') && yamlText.includes('condition: service_healthy');
}

test('Compose dev wajib mendefinisikan healthcheck dan depends_on service_healthy', () => {
  const valid = 'services:\n  postgres:\n    healthcheck:\n      test: ["CMD", "pg_isready"]\n  api:\n    depends_on:\n      postgres:\n        condition: service_healthy\n';
  assert.equal(verifyComposeHealthcheck(valid), true);
  assert.equal(verifyComposeHealthcheck('services:\n  api:\n    image: node:24-alpine\n'), false);
});
