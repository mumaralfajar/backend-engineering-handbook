import assert from 'node:assert/strict';
import { test } from 'node:test';

function rollbackTraffic(revisions: string[], current: string): { active: string; trafficPct: number } {
  const idx = revisions.indexOf(current);
  if (idx <= 0) throw new Error('Tidak ada revisi sebelumnya');
  return { active: revisions[idx - 1]!, trafficPct: 100 };
}

test('Rollback Cloud Run memindahkan 100% trafik ke revisi stabil sebelumnya', () => {
  const result = rollbackTraffic(['rev-001', 'rev-002'], 'rev-002');
  assert.deepEqual(result, { active: 'rev-001', trafficPct: 100 });
});
