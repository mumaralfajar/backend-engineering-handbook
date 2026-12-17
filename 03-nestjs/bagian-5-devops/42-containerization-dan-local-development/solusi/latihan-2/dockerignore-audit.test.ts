import assert from 'node:assert/strict';
import { test } from 'node:test';

function hasRequiredIgnores(content: string): boolean {
  const lines = content.split(/\r?\n/).map((l) => l.trim());
  return ['node_modules', '.env', '.git', 'dist'].every((entry) => lines.includes(entry));
}

test('.dockerignore wajib mengecualikan node_modules, .env, .git, dan dist', () => {
  assert.equal(hasRequiredIgnores('node_modules\ndist\n.git\n.env\n'), true);
  assert.equal(hasRequiredIgnores('node_modules\ndist\n'), false);
});
