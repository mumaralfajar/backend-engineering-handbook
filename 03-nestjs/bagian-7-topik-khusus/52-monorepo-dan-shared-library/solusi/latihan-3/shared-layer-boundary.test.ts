import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function findBoundaryViolations(graph: Record<string, string[]>): string[] {
  const errors: string[] = [];
  for (const [pkg, deps] of Object.entries(graph)) {
    if (!pkg.startsWith('libs/')) continue;
    for (const dep of deps) {
      if (dep.startsWith('apps/')) errors.push(`${pkg}->${dep}`);
    }
  }
  return errors;
}

describe('Latihan 3 — Shared Layer Boundary', () => {
  it('melarang libs/* mengimpor apps/*', () => {
    const violations = findBoundaryViolations({
      'libs/domain-kit': ['apps/api'],
      'apps/api': ['libs/domain-kit'],
    });
    assert.deepEqual(violations, ['libs/domain-kit->apps/api']);
  });
});
