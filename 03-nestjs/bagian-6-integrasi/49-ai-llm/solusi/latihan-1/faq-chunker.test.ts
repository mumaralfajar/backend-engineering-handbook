import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function chunkTokens(text: string, size = 600, overlap = 80): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const step = size - overlap;
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += step) {
    chunks.push(words.slice(i, i + size).join(' '));
    if (i + size >= words.length) break;
  }
  return chunks;
}

describe('Latihan 1 — FAQ Chunker', () => {
  it('menghasilkan chunk 600 token dengan overlap 80 token antar-potongan', () => {
    const sample = Array.from({ length: 1120 }, (_, i) => `tok${i}`).join(' ');
    const chunks = chunkTokens(sample, 600, 80);
    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].split(' ').length, 600);
    assert.equal(chunks[1].split(' ')[0], 'tok520');
  });
});
