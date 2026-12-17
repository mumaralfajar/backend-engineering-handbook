import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

// Catatan: file solusi mandiri ini berjalan tanpa dependency eksternal sehingga memakai pendekatan jumlah kata.
// Pada proyek kode/antrerapi-ai, chunking memakai tokenizer BPE asli (js-tiktoken cl100k_base).
function chunkWords(text: string, maxWords = 600, overlapWords = 80): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const step = maxWords - overlapWords;
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += step) {
    chunks.push(words.slice(i, i + maxWords).join(' '));
    if (i + maxWords >= words.length) break;
  }
  return chunks;
}

describe('Latihan 1 — FAQ Chunker (pendekatan kata mandiri)', () => {
  it('menghasilkan chunk 600 kata dengan overlap 80 kata antar-potongan', () => {
    const sample = Array.from({ length: 1120 }, (_, i) => `kata${i}`).join(' ');
    const chunks = chunkWords(sample, 600, 80);
    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].split(' ').length, 600);
    assert.equal(chunks[1].split(' ')[0], 'kata520');
  });
});
