import assert from 'node:assert/strict';
import { StringDecoder } from 'node:string_decoder';
import { describe, it } from 'node:test';

describe('Latihan 4 — Buffer UTF-8 Slicing', () => {
  it('menghindari karakter rusak saat memotong karakter multi-byte antar chunk', () => {
    const full = Buffer.from('AntreRapi €100', 'utf8');
    const euroIndex = full.indexOf(0xe2); // byte pertama dari simbol € (3 byte)
    const part1 = full.subarray(0, euroIndex + 1);
    const part2 = full.subarray(euroIndex + 1);

    const decoder = new StringDecoder('utf8');
    const text = decoder.write(part1) + decoder.write(part2) + decoder.end();
    assert.equal(text, 'AntreRapi €100');
  });
});
