import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function affectedApps(graph: Record<string, string[]>, changed: string[]): string[] {
  const dirty = new Set(changed);
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const [pkg, deps] of Object.entries(graph)) {
      if (!dirty.has(pkg) && deps.some((d) => dirty.has(d))) {
        dirty.add(pkg);
        progressed = true;
      }
    }
  }
  return Array.from(dirty).filter((p) => p.startsWith('apps/')).sort();
}

describe('Latihan 1 — Affected Apps Resolver', () => {
  it('hanya memilih app yang terdampak perubahan library', () => {
    const graph = {
      'apps/api': ['libs/contracts'],
      'apps/notification-service': ['libs/contracts'],
      'apps/billing-service': ['libs/domain-kit'],
      'libs/contracts': [],
      'libs/domain-kit': [],
    };
    assert.deepEqual(affectedApps(graph, ['libs/domain-kit']), ['apps/billing-service']);
  });
});
