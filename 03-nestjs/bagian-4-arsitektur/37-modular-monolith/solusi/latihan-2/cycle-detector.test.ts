import assert from 'node:assert/strict';
import { test } from 'node:test';

function hasCycle(graph: Record<string, string[]>): boolean {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function dfs(node: string): boolean {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of graph[node] ?? []) {
      if (dfs(next)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  }
  return Object.keys(graph).some(dfs);
}

test('detektor mendeteksi circular dependency antarmodul', () => {
  assert.equal(hasCycle({ booking: ['billing'], billing: [] }), false);
  assert.equal(hasCycle({ booking: ['billing'], billing: ['booking'] }), true);
});
