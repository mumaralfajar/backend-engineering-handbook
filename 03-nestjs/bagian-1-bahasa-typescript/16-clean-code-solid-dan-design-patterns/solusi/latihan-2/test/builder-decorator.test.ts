import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BuilderPaket, denganCapWaktu } from '../src/builder-decorator.ts';

describe('Latihan 2 · Builder + Functional Decorator', () => {
  it('membangun objek lalu membungkus eksekutor dengan decorator', () => {
    const paket = new BuilderPaket().denganId('SMR-3').denganHargaSen(150_000_00).build();
    const eksekutor = denganCapWaktu((p) => `${p.id}:${p.hargaSen}`);
    assert.equal(eksekutor(paket), 'AUDIT->SMR-3:15000000');
  });
});
