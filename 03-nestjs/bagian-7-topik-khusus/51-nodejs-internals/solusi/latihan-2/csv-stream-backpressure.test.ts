import assert from 'node:assert/strict';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { describe, it } from 'node:test';

describe('Latihan 2 — CSV Stream Backpressure', () => {
  it('mengalirkan 500 baris lewat pipeline tanpa menumpuk seluruh string di memori', async () => {
    let i = 0;
    const source = new Readable({
      objectMode: true,
      read() {
        if (i >= 500) return this.push(null);
        i++;
        this.push({ id: i, amount: 85000 });
      },
    });
    const toCsv = new Transform({
      writableObjectMode: true,
      transform(row: { id: number; amount: number }, _enc, cb) {
        cb(null, `${row.id},${row.amount}\n`);
      },
    });
    let lines = 0;
    const sink = new Writable({
      write(chunk: Buffer, _enc, cb) {
        lines += chunk.toString('utf8').trim().split('\n').length;
        cb();
      },
    });

    await pipeline(source, toCsv, sink);
    assert.equal(lines, 500);
  });
});
