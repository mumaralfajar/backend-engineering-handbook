import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function hasCycle(graph: Record<string, string[]>): boolean {
  const visited = new Set<string>();
  const stack = new Set<string>();
  const dfs = (n: string): boolean => {
    visited.add(n);
    stack.add(n);
    for (const d of graph[n] ?? []) {
      if (stack.has(d)) return true;
      if (!visited.has(d) && dfs(d)) return true;
    }
    stack.delete(n);
    return false;
  };
  return Object.keys(graph).some((n) => !visited.has(n) && dfs(n));
}

describe('Latihan 2 — Workspace Cycle Detector', () => {
  it('mendeteksi siklus antar-library', () => {
    assert.equal(hasCycle({ 'libs/a': ['libs/b'], 'libs/b': ['libs/a'] }), true);
    assert.equal(hasCycle({ 'apps/api': ['libs/a'], 'libs/a': [] }), false);
  });
});
