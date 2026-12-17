import assert from 'node:assert/strict';
import { test } from 'node:test';

function lintDockerfile(content: string): string[] {
  const errors: string[] = [];
  if (!/FROM\s+.+\s+AS\s+builder/i.test(content)) errors.push('Wajib multi-stage AS builder');
  if (!/USER\s+node/i.test(content)) errors.push('Wajib USER node (non-root)');
  if (/FROM\s+[^\s]+:latest/i.test(content)) errors.push('Dilarang memakai tag :latest');
  return errors;
}

test('Dockerfile multi-stage non-root lolos linter', () => {
  const valid = 'FROM node:24-alpine AS builder\nFROM node:24-alpine AS runner\nUSER node\n';
  assert.deepEqual(lintDockerfile(valid), []);

  const bad = 'FROM node:latest\nCMD ["node", "index.js"]\n';
  assert.equal(lintDockerfile(bad).length, 3);
});
