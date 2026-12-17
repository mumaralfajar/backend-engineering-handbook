import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

interface DocVec {
  id: string;
  tenantId: string;
  source: string;
  vec: [number, number];
}

function cosine(a: [number, number], b: [number, number]): number {
  const dot = a[0] * b[0] + a[1] * b[1];
  const na = Math.hypot(a[0], a[1]);
  const nb = Math.hypot(b[0], b[1]);
  return na && nb ? dot / (na * nb) : 0;
}

function searchTenantRag(docs: DocVec[], tenantId: string, query: [number, number], minScore = 0.75) {
  const hits = docs
    .filter((d) => d.tenantId === tenantId)
    .map((d) => ({ ...d, score: cosine(d.vec, query) }))
    .filter((d) => d.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  return hits.length > 0 ? { hits, escalate: false } : { hits: [], escalate: true };
}

describe('Latihan 2 — Tenant RAG Retriever', () => {
  it('mengisolasi hasil pencarian per tenant dan mengeskalasi jika di bawah ambang kemiripan', () => {
    const docs: DocVec[] = [
      { id: '1', tenantId: 'klinik-senja', source: 'dp.md', vec: [1, 0] },
      { id: '2', tenantId: 'salon-melati', source: 'harga.md', vec: [1, 0] },
    ];
    const ok = searchTenantRag(docs, 'klinik-senja', [1, 0]);
    assert.equal(ok.escalate, false);
    assert.deepEqual(ok.hits.map((h) => h.id), ['1']);

    const miss = searchTenantRag(docs, 'klinik-senja', [0, 1]);
    assert.equal(miss.escalate, true);
  });
});
